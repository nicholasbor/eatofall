-- M3: tables and functions behind POST /generate-meals.
--
-- recipes            every recipe the AI writes, with nutrition our code worked out
-- meal_plans         one row per generated day of meals
-- meal_plan_entries  which recipe fills each meal or snack slot of a plan
-- meal_generations   a log of every generation attempt, good or failed; the
--                    daily limit counts it, so failed attempts (which still
--                    cost an AI call) count too
--
-- This is user data, so every table has user_id (from Supabase Auth) and
-- row-level security: a signed-in user only ever sees their own rows.
-- The Edge Function talks to these tables as the signed-in user (with their
-- JWT), not as service_role, so RLS applies to it as well.
--
-- Functions (like PL/SQL procedures, called from the Edge Function):
--   match_ingredients(names)       best confident food for each name, in one call (service_role only)
--   start_meal_generation(limit)   checks the daily limit and logs a new attempt
--   fail_meal_generation(id, why)  marks an attempt as failed
--   save_meal_plan(id, plan)       saves recipes, plan and entries in one transaction

-- ---------------------------------------------------------------------------
-- recipes
-- ---------------------------------------------------------------------------
create table public.recipes (
  recipe_id         bigint generated always as identity primary key,
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name              text not null check (length(name) between 1 and 200),
  cuisine           text,
  servings          integer not null default 1 check (servings between 1 and 12),
  -- [{ "name": "rolled oats", "food_id": 123, "food_name": "Oats, rolled, uncooked", "grams": 50 }, ...]
  -- grams are for the whole recipe (all servings)
  ingredients_json  jsonb not null check (jsonb_typeof(ingredients_json) = 'array'),
  steps_json        jsonb not null check (jsonb_typeof(steps_json) = 'array'),
  prep_minutes      integer check (prep_minutes between 0 and 1440),
  -- Nutrition per serving, calculated by our code from the foods table
  -- (CLAUDE.md rule 1: never the model's own numbers)
  kcal_per_serving  numeric(7,1) not null check (kcal_per_serving >= 0),
  protein_g         numeric(6,1) not null check (protein_g >= 0),
  fat_g             numeric(6,1) not null check (fat_g >= 0),
  carbs_g           numeric(6,1) not null check (carbs_g >= 0),
  source            text not null default 'ai' check (source in ('ai', 'user')),
  model             text,          -- which AI model wrote it, for later comparison
  created_at        timestamptz not null default now()
);

create index recipes_user_idx on public.recipes (user_id, created_at desc);

-- ---------------------------------------------------------------------------
-- meal_generations: one row per call to POST /generate-meals
-- ---------------------------------------------------------------------------
create table public.meal_generations (
  generation_id  bigint generated always as identity primary key,
  user_id        uuid not null references auth.users (id) on delete cascade,
  started_at     timestamptz not null default now(),
  finished_at    timestamptz,
  status         text not null default 'running' check (status in ('running', 'succeeded', 'failed')),
  error          text,
  ai_calls       integer not null default 0 check (ai_calls >= 0)
);

create index meal_generations_user_idx on public.meal_generations (user_id, started_at desc);

-- ---------------------------------------------------------------------------
-- meal_plans and meal_plan_entries
-- ---------------------------------------------------------------------------
create table public.meal_plans (
  plan_id           bigint generated always as identity primary key,
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  generation_id     bigint references public.meal_generations (generation_id) on delete set null,
  plan_date         date not null,
  target_kcal       numeric(7,1) not null check (target_kcal > 0),
  target_protein_g  numeric(6,1) not null check (target_protein_g >= 0),
  target_fat_g      numeric(6,1) not null check (target_fat_g >= 0),
  target_carbs_g    numeric(6,1) not null check (target_carbs_g >= 0),
  total_kcal        numeric(7,1) not null check (total_kcal >= 0),
  total_protein_g   numeric(6,1) not null check (total_protein_g >= 0),
  total_fat_g       numeric(6,1) not null check (total_fat_g >= 0),
  total_carbs_g     numeric(6,1) not null check (total_carbs_g >= 0),
  created_at        timestamptz not null default now()
);

-- A day can be generated more than once; the newest plan for a date is the
-- current one, so this index answers "today's plan" quickly.
create index meal_plans_user_date_idx on public.meal_plans (user_id, plan_date, created_at desc);

create table public.meal_plan_entries (
  plan_id    bigint not null references public.meal_plans (plan_id) on delete cascade,
  slot       text not null check (slot in ('breakfast', 'lunch', 'dinner', 'snack')),
  position   smallint not null default 1 check (position between 1 and 9),  -- snack 1, snack 2...
  recipe_id  bigint not null references public.recipes (recipe_id),
  batch_id   bigint,            -- batch cooking (V2); no table yet
  servings   numeric(4,2) not null default 1 check (servings > 0),
  locked     boolean not null default false,
  primary key (plan_id, slot, position)
);

create index meal_plan_entries_recipe_idx on public.meal_plan_entries (recipe_id);

-- ---------------------------------------------------------------------------
-- Row-level security: each user sees only their own rows.
-- (select auth.uid()) is written in brackets so Postgres works it out once
-- per query instead of once per row.
-- ---------------------------------------------------------------------------
alter table public.recipes           enable row level security;
alter table public.meal_generations  enable row level security;
alter table public.meal_plans        enable row level security;
alter table public.meal_plan_entries enable row level security;

create policy recipes_own on public.recipes
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy meal_plans_own on public.meal_plans
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Entries have no user_id: they belong to whoever owns the plan (and recipe).
create policy meal_plan_entries_own on public.meal_plan_entries
  for all to authenticated
  using (exists (select 1 from public.meal_plans p
                  where p.plan_id = meal_plan_entries.plan_id
                    and p.user_id = (select auth.uid())))
  with check (exists (select 1 from public.meal_plans p
                       where p.plan_id = meal_plan_entries.plan_id
                         and p.user_id = (select auth.uid()))
          and exists (select 1 from public.recipes r
                       where r.recipe_id = meal_plan_entries.recipe_id
                         and r.user_id = (select auth.uid())));

-- Users may read their own generation log, but only the functions below
-- (SECURITY DEFINER) write it, so nobody can delete rows to dodge the limit.
create policy meal_generations_read_own on public.meal_generations
  for select to authenticated
  using (user_id = (select auth.uid()));

revoke insert, update, delete on public.meal_generations from anon, authenticated;
revoke all on public.recipes, public.meal_plans, public.meal_plan_entries, public.meal_generations from anon;

-- ---------------------------------------------------------------------------
-- match_ingredients: the best confident food for each name, in one round trip.
-- Wraps M2's match_ingredient(name, 1) with a LATERAL join (like calling a
-- pipelined table function once per row in Oracle). Names with no confident
-- match come back with null food columns, so the caller can flag them.
-- each_g is the weight of one whole item (one egg) when we know it.
-- ---------------------------------------------------------------------------
create or replace function public.match_ingredients(p_names text[])
returns table (
  name                text,
  food_id             bigint,
  food_name           text,
  score               numeric,
  kcal_per_100g       numeric,
  protein_g_per_100g  numeric,
  fat_g_per_100g      numeric,
  carbs_g_per_100g    numeric,
  food_groups         text[],
  each_g              numeric
)
language sql
stable
set search_path = ''
as $$
  select n.name,
         m.food_id,
         m.food_name,
         m.score,
         m.kcal_per_100g,
         m.protein_g_per_100g,
         m.fat_g_per_100g,
         m.carbs_g_per_100g,
         m.food_groups,
         u.grams
    from unnest(p_names) with ordinality as n(name, ord)
    left join lateral public.match_ingredient(n.name, 1) m
           on m.is_confident
    left join public.unit_conversions u
           on u.food_id = m.food_id and u.unit = 'each'
   order by n.ord;
$$;

comment on function public.match_ingredients(text[]) is
  'Best confident food for each ingredient name (null when there is none). Backend only.';

revoke execute on function public.match_ingredients(text[]) from public, anon, authenticated;
grant execute on function public.match_ingredients(text[]) to service_role;

-- ---------------------------------------------------------------------------
-- start_meal_generation: enforce the daily limit, then log the attempt.
-- Counts attempts in the last 24 hours (a rolling day, so time zones don't
-- matter). Raises SQLSTATE 'P0429' when the limit is reached; the Edge
-- Function turns that into HTTP 429 Too Many Requests.
-- SECURITY DEFINER runs it with the owner's rights (like an Oracle
-- definer-rights procedure), so it can write the log the user can't.
-- ---------------------------------------------------------------------------
create or replace function public.start_meal_generation(p_daily_limit integer default 10)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user  uuid := auth.uid();
  v_count integer;
  v_id    bigint;
begin
  if v_user is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;

  -- One generation check at a time per user, so two quick taps can't both
  -- slip under the limit. The lock is released at the end of the transaction.
  perform pg_advisory_xact_lock(hashtext('meal_generation:' || v_user::text));

  select count(*) into v_count
    from public.meal_generations
   where user_id = v_user
     and started_at > now() - interval '24 hours';

  if v_count >= least(coalesce(p_daily_limit, 10), 10) then
    raise exception 'Daily meal generation limit reached (% in the last 24 hours)', v_count
      using errcode = 'P0429';
  end if;

  insert into public.meal_generations (user_id) values (v_user)
  returning generation_id into v_id;

  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- fail_meal_generation: record why an attempt failed.
-- ---------------------------------------------------------------------------
create or replace function public.fail_meal_generation(p_generation_id bigint, p_error text, p_ai_calls integer default 0)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.meal_generations
     set status = 'failed',
         finished_at = now(),
         error = left(p_error, 2000),
         ai_calls = greatest(coalesce(p_ai_calls, 0), 0)
   where generation_id = p_generation_id
     and user_id = auth.uid()
     and status = 'running';
end;
$$;

-- ---------------------------------------------------------------------------
-- save_meal_plan: save a whole day in one transaction, so a plan is never
-- half-saved. p_plan is the JSON the Edge Function builds:
-- {
--   "plan_date": "2026-12-12",
--   "target": { "kcal": 2000, "protein_g": 150, "fat_g": 60, "carbs_g": 210 },
--   "totals": { "kcal": 1985, "protein_g": 148, "fat_g": 62, "carbs_g": 205 },
--   "ai_calls": 1,
--   "meals": [ { "slot": "breakfast", "position": 1, "servings": 1,
--                "recipe": { "name": ..., "cuisine": ..., "servings": 1,
--                            "ingredients": [...], "steps": [...], "prep_minutes": 5,
--                            "kcal_per_serving": ..., "protein_g": ..., "fat_g": ...,
--                            "carbs_g": ..., "model": ... } }, ... ]
-- }
-- SECURITY INVOKER (the default): it runs as the signed-in user, so the RLS
-- policies above still check every row it inserts.
-- Returns the new plan_id.
-- ---------------------------------------------------------------------------
create or replace function public.save_meal_plan(p_generation_id bigint, p_plan jsonb)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  v_user       uuid := auth.uid();
  v_plan_id    bigint;
  v_recipe_id  bigint;
  v_meal       jsonb;
  v_recipe     jsonb;
begin
  if v_user is null then
    raise exception 'Not signed in' using errcode = '28000';
  end if;

  insert into public.meal_plans (
    user_id, generation_id, plan_date,
    target_kcal, target_protein_g, target_fat_g, target_carbs_g,
    total_kcal, total_protein_g, total_fat_g, total_carbs_g)
  values (
    v_user, p_generation_id, (p_plan ->> 'plan_date')::date,
    (p_plan -> 'target' ->> 'kcal')::numeric,
    (p_plan -> 'target' ->> 'protein_g')::numeric,
    (p_plan -> 'target' ->> 'fat_g')::numeric,
    (p_plan -> 'target' ->> 'carbs_g')::numeric,
    (p_plan -> 'totals' ->> 'kcal')::numeric,
    (p_plan -> 'totals' ->> 'protein_g')::numeric,
    (p_plan -> 'totals' ->> 'fat_g')::numeric,
    (p_plan -> 'totals' ->> 'carbs_g')::numeric)
  returning plan_id into v_plan_id;

  -- Like a PL/SQL cursor FOR loop over the meals array
  for v_meal in select value from jsonb_array_elements(p_plan -> 'meals') loop
    v_recipe := v_meal -> 'recipe';

    insert into public.recipes (
      user_id, name, cuisine, servings, ingredients_json, steps_json, prep_minutes,
      kcal_per_serving, protein_g, fat_g, carbs_g, source, model)
    values (
      v_user,
      v_recipe ->> 'name',
      v_recipe ->> 'cuisine',
      coalesce((v_recipe ->> 'servings')::integer, 1),
      v_recipe -> 'ingredients',
      v_recipe -> 'steps',
      (v_recipe ->> 'prep_minutes')::integer,
      (v_recipe ->> 'kcal_per_serving')::numeric,
      (v_recipe ->> 'protein_g')::numeric,
      (v_recipe ->> 'fat_g')::numeric,
      (v_recipe ->> 'carbs_g')::numeric,
      'ai',
      v_recipe ->> 'model')
    returning recipe_id into v_recipe_id;

    insert into public.meal_plan_entries (plan_id, slot, position, recipe_id, servings)
    values (
      v_plan_id,
      v_meal ->> 'slot',
      coalesce((v_meal ->> 'position')::smallint, 1),
      v_recipe_id,
      coalesce((v_meal ->> 'servings')::numeric, 1));
  end loop;

  -- Mark the attempt as done. This table is only writable through
  -- SECURITY DEFINER functions, so this goes through a small helper below.
  perform public.finish_meal_generation(p_generation_id, coalesce((p_plan ->> 'ai_calls')::integer, 0));

  return v_plan_id;
end;
$$;

create or replace function public.finish_meal_generation(p_generation_id bigint, p_ai_calls integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.meal_generations
     set status = 'succeeded',
         finished_at = now(),
         ai_calls = greatest(coalesce(p_ai_calls, 0), 0)
   where generation_id = p_generation_id
     and user_id = auth.uid()
     and status = 'running';
end;
$$;

-- Only signed-in users may call the generation functions.
revoke execute on function public.start_meal_generation(integer)               from public, anon;
revoke execute on function public.fail_meal_generation(bigint, text, integer)  from public, anon;
revoke execute on function public.save_meal_plan(bigint, jsonb)                from public, anon;
revoke execute on function public.finish_meal_generation(bigint, integer)      from public, anon;
grant  execute on function public.start_meal_generation(integer)               to authenticated;
grant  execute on function public.fail_meal_generation(bigint, text, integer)  to authenticated;
grant  execute on function public.save_meal_plan(bigint, jsonb)                to authenticated;
grant  execute on function public.finish_meal_generation(bigint, integer)      to authenticated;
