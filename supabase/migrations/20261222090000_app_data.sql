-- M4 part 1: the user's own data, and the functions the app's endpoints call.
--
-- profiles          one row per user: body metrics, goal, units, meals per day
-- weight_log        weight history; the newest row is the current weight
-- user_preferences  liked/disliked cuisines, excluded foods and food groups
-- pantry_items      what each user has in the kitchen
-- saved_recipes     recipes a user has liked or saved
--
-- As in M3, every table has user_id and row-level security, and the Edge
-- Functions call the functions below as the signed-in user, so a user can only
-- ever reach their own rows. The exceptions (search_foods, foods_by_id) read the
-- backend-only food tables, so only service_role may run them.
--
-- The functions return jsonb: the Edge Function passes it straight on to the
-- app. Think of them as a PL/SQL package that is the only door to the tables.

-- ---------------------------------------------------------------------------
-- profiles
-- The checks here are a last line of defence (sane ranges). The real safety
-- rules (18+, BMI >= 18.5, safe calorie range) need the calculator, so the
-- Edge Function runs them before it calls save_profile().
-- ---------------------------------------------------------------------------
create table public.profiles (
  user_id         uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  sex             text not null check (sex in ('male', 'female')),
  birth_date      date not null,
  height_cm       numeric(5,2) not null check (height_cm between 100 and 250),
  activity_level  text not null check (activity_level in ('sedentary', 'light', 'moderate', 'very')),
  goal_type       text not null check (goal_type in ('lose_fat', 'recomposition', 'maintenance')),
  goal_weight_kg  numeric(5,2) check (goal_weight_kg between 30 and 300),
  goal_date       date,
  unit_system     text not null default 'metric' check (unit_system in ('metric', 'imperial')),
  meals_per_day   smallint not null default 3 check (meals_per_day between 1 and 3),
  snacks_per_day  smallint not null default 1 check (snacks_per_day between 0 and 3),
  -- The user's own macros; all null = use the suggested split
  protein_g       numeric(6,1) check (protein_g >= 0),
  fat_g           numeric(6,1) check (fat_g >= 0),
  carbs_g         numeric(6,1) check (carbs_g >= 0),
  updated_at      timestamptz not null default now(),
  constraint profiles_lose_fat_goal check (goal_type <> 'lose_fat' or (goal_weight_kg is not null and goal_date is not null)),
  constraint profiles_macros_together check (num_nulls(protein_g, fat_g, carbs_g) in (0, 3))
);

create table public.weight_log (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  logged_on  date not null,
  weight_kg  numeric(5,2) not null check (weight_kg between 30 and 300),
  primary key (user_id, logged_on)
);

create table public.user_preferences (
  user_id  uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind     text not null check (kind in ('cuisine_like', 'cuisine_dislike', 'exclude_food', 'exclude_group')),
  value    text not null check (length(value) between 1 and 100),
  primary key (user_id, kind, value)
);

create table public.pantry_items (
  pantry_item_id  bigint generated always as identity primary key,
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  food_id         bigint not null references public.foods (food_id),
  -- What the user calls it ("rolled oats"); recipes use this name
  name            text not null check (length(name) between 1 and 100),
  added_on        date not null default current_date,
  unique (user_id, food_id)
);

-- A saved recipe can be reused on a later day. The reused copy has its own
-- row in recipes (its amounts are rescaled for that day); origin_recipe_id
-- points back at the recipe it came from, so likes stay in one place.
alter table public.recipes
  add column origin_recipe_id bigint references public.recipes (recipe_id) on delete set null;
create index recipes_origin_idx on public.recipes (origin_recipe_id);

create table public.saved_recipes (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  recipe_id  bigint not null references public.recipes (recipe_id) on delete cascade,
  liked      boolean not null default false,
  saved      boolean not null default false,
  saved_on   timestamptz not null default now(),
  primary key (user_id, recipe_id),
  check (liked or saved)   -- neither = no row
);
create index saved_recipes_recipe_idx on public.saved_recipes (recipe_id);

-- ---------------------------------------------------------------------------
-- Row-level security and rights
-- ---------------------------------------------------------------------------
alter table public.profiles         enable row level security;
alter table public.weight_log       enable row level security;
alter table public.user_preferences enable row level security;
alter table public.pantry_items     enable row level security;
alter table public.saved_recipes    enable row level security;

create policy profiles_own on public.profiles for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy weight_log_own on public.weight_log for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy user_preferences_own on public.user_preferences for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy pantry_items_own on public.pantry_items for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
-- A user can only save a recipe that is theirs
create policy saved_recipes_own on public.saved_recipes for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid())
          and exists (select 1 from public.recipes r
                       where r.recipe_id = saved_recipes.recipe_id
                         and r.user_id = (select auth.uid())));

revoke all on public.profiles, public.weight_log, public.user_preferences,
              public.pantry_items, public.saved_recipes from anon;
grant select, insert, update, delete
   on public.profiles, public.weight_log, public.user_preferences,
      public.pantry_items, public.saved_recipes
   to authenticated;

-- ---------------------------------------------------------------------------
-- get_account: everything the app needs when it opens, in one call.
-- profile is null until the user has filled it in.
-- ---------------------------------------------------------------------------
create or replace function public.get_account()
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'profile', (
      select jsonb_build_object(
               'units',      p.unit_system,
               'sex',        p.sex,
               'birth_date', p.birth_date,
               'height_cm',  p.height_cm,
               'weight_kg',  w.weight_kg,
               'weighed_on', w.logged_on,
               'activity',   p.activity_level,
               -- jsonb_strip_nulls drops goal_weight_kg and goal_date when unused
               'goal',       jsonb_strip_nulls(jsonb_build_object(
                               'type', p.goal_type,
                               'goal_weight_kg', p.goal_weight_kg,
                               'goal_date', p.goal_date)),
               'custom_macros', case when p.protein_g is not null then
                               jsonb_build_object('protein_g', p.protein_g, 'fat_g', p.fat_g, 'carbs_g', p.carbs_g)
                             end)
        from public.profiles p
        join lateral (select l.weight_kg, l.logged_on
                        from public.weight_log l
                       where l.user_id = p.user_id
                       order by l.logged_on desc
                       limit 1) w on true
       where p.user_id = auth.uid()),
    'settings', (
      select jsonb_build_object('meals_per_day',  coalesce(max(p.meals_per_day), 3),
                                'snacks_per_day', coalesce(max(p.snacks_per_day), 1))
        from public.profiles p
       where p.user_id = auth.uid()),
    'preferences', (
      select jsonb_build_object(
               'cuisine_like',    coalesce(jsonb_agg(u.value order by u.value) filter (where u.kind = 'cuisine_like'), '[]'),
               'cuisine_dislike', coalesce(jsonb_agg(u.value order by u.value) filter (where u.kind = 'cuisine_dislike'), '[]'),
               'exclude_food',    coalesce(jsonb_agg(u.value order by u.value) filter (where u.kind = 'exclude_food'), '[]'),
               'exclude_group',   coalesce(jsonb_agg(u.value order by u.value) filter (where u.kind = 'exclude_group'), '[]'))
        from public.user_preferences u
       where u.user_id = auth.uid()));
$$;

-- ---------------------------------------------------------------------------
-- save_profile: insert or update the profile, and log the weight.
-- p_today is the user's own calendar date. An unchanged weight keeps its old
-- weigh-in date, because the calorie deficit is worked out from that date.
-- ---------------------------------------------------------------------------
create or replace function public.save_profile(p_profile jsonb, p_today date)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_weight  numeric := (p_profile ->> 'weight_kg')::numeric;
  v_last    numeric;
  v_macros  jsonb := nullif(p_profile -> 'custom_macros', 'null'::jsonb);
begin
  -- "insert ... on conflict do update" is Postgres's MERGE-style upsert
  insert into public.profiles as p (
    user_id, sex, birth_date, height_cm, activity_level, goal_type, goal_weight_kg, goal_date,
    unit_system, protein_g, fat_g, carbs_g)
  values (
    auth.uid(),
    p_profile ->> 'sex',
    (p_profile ->> 'birth_date')::date,
    (p_profile ->> 'height_cm')::numeric,
    p_profile ->> 'activity',
    p_profile -> 'goal' ->> 'type',
    (p_profile -> 'goal' ->> 'goal_weight_kg')::numeric,
    (p_profile -> 'goal' ->> 'goal_date')::date,
    p_profile ->> 'units',
    (v_macros ->> 'protein_g')::numeric,
    (v_macros ->> 'fat_g')::numeric,
    (v_macros ->> 'carbs_g')::numeric)
  on conflict (user_id) do update set
    sex            = excluded.sex,
    birth_date     = excluded.birth_date,
    height_cm      = excluded.height_cm,
    activity_level = excluded.activity_level,
    goal_type      = excluded.goal_type,
    goal_weight_kg = excluded.goal_weight_kg,
    goal_date      = excluded.goal_date,
    unit_system    = excluded.unit_system,
    protein_g      = excluded.protein_g,
    fat_g          = excluded.fat_g,
    carbs_g        = excluded.carbs_g,
    updated_at     = now();

  select l.weight_kg into v_last
    from public.weight_log l
   where l.user_id = auth.uid()
   order by l.logged_on desc
   limit 1;

  -- 0.05 kg: the app shows one decimal, so smaller differences are only rounding
  if v_last is null or abs(v_last - v_weight) >= 0.05 then
    -- A weigh-in dated later than today (a phone with a wrong clock) would hide this one
    delete from public.weight_log l where l.user_id = auth.uid() and l.logged_on > p_today;
    insert into public.weight_log (user_id, logged_on, weight_kg)
    values (auth.uid(), p_today, v_weight)
    on conflict (user_id, logged_on) do update set weight_kg = excluded.weight_kg;
  end if;

  return public.get_account();
end;
$$;

create or replace function public.save_settings(p_settings jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
begin
  update public.profiles
     set unit_system    = coalesce(p_settings ->> 'units', unit_system),
         meals_per_day  = coalesce((p_settings ->> 'meals_per_day')::smallint, meals_per_day),
         snacks_per_day = coalesce((p_settings ->> 'snacks_per_day')::smallint, snacks_per_day),
         updated_at     = now()
   where user_id = auth.uid();
  return public.get_account();
end;
$$;

/* Replaces all of the user's preferences with the lists sent:
   { "cuisine_like": ["Thai"], "cuisine_dislike": [], "exclude_food": [], "exclude_group": ["lactose"] } */
create or replace function public.save_preferences(p_preferences jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
begin
  delete from public.user_preferences where user_id = auth.uid();
  insert into public.user_preferences (user_id, kind, value)
  select distinct auth.uid(), k.key, trim(v.value)
    from jsonb_each(p_preferences) k
   cross join lateral jsonb_array_elements_text(k.value) v
   where trim(v.value) <> '';
  return public.get_account();
end;
$$;

-- ---------------------------------------------------------------------------
-- Foods: search for the pantry's autocomplete, and lookup by id (backend only)
-- ---------------------------------------------------------------------------

/* Best foods for what's typed so far, best first. Everyday names (aliases)
   come before full FSANZ names, and "starts with" before "contains"; the
   fuzzy match at the end forgives typos ("brocoli"). One row per food.
   Aliases are stored in the singular ("rolled oat"), so when the user has typed
   a whole alias the name comes back as they typed it ("rolled oats"). */
create or replace function public.search_foods(p_query text, p_limit integer default 8)
returns table (food_id bigint, name text, food_name text)
language sql
stable
set search_path = ''
as $$
  with q as (
    -- escape % and _ so they aren't treated as LIKE wildcards
    select n.q, replace(replace(replace(n.q, '\', '\\'), '%', '\%'), '_', '\_') as like_q
      from (select public.normalise_food_name(p_query) as q) n
     where length(n.q) >= 2
  ),
  hits as (
    select a.food_id,
           case when a.alias = q.q then lower(trim(p_query)) else a.alias end as name,
           case when a.alias = q.q then 0
                when a.alias like q.like_q || '%' then 1
                when a.alias like '% ' || q.like_q || '%' then 3
                else 5 end as grp,
           extensions.word_similarity(q.q, a.alias) as sim
      from public.food_aliases a cross join q
     where a.alias like q.like_q || '%'
        or a.alias like '% ' || q.like_q || '%'
        or extensions.word_similarity(q.q, a.alias) >= 0.5
    union all
    select f.food_id, f.name,
           case when f.search_name = q.q then 0
                when f.search_name like q.like_q || '%' then 2
                when f.search_name like '% ' || q.like_q || '%' then 4
                else 6 end,
           extensions.word_similarity(q.q, f.search_name)
      from public.foods f cross join q
     where f.search_name like q.like_q || '%'
        or f.search_name like '% ' || q.like_q || '%'
        or extensions.word_similarity(q.q, f.search_name) >= 0.5
  ),
  best as (
    -- distinct on = keep the first row per food (like row_number() = 1 in Oracle)
    select distinct on (h.food_id) h.*
      from hits h
     order by h.food_id, h.grp, h.sim desc, length(h.name), h.name
  )
  select b.food_id, left(b.name, 100), f.name
    from best b
    join public.foods f on f.food_id = b.food_id
   order by b.grp, b.sim desc, f.is_raw desc, length(b.name), b.name
   limit least(greatest(coalesce(p_limit, 8), 1), 25);
$$;

/* Nutrition for known foods, in the same shape as match_ingredients(). */
create or replace function public.foods_by_id(p_food_ids bigint[])
returns table (
  food_id             bigint,
  food_name           text,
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
  select f.food_id, f.name, f.kcal_per_100g, f.protein_g_per_100g, f.fat_g_per_100g,
         f.carbs_g_per_100g, f.food_groups, u.grams
    from public.foods f
    left join public.unit_conversions u on u.food_id = f.food_id and u.unit = 'each'
   where f.food_id = any (p_food_ids);
$$;

-- ---------------------------------------------------------------------------
-- Pantry
-- ---------------------------------------------------------------------------
create or replace function public.get_pantry()
returns jsonb
language sql
stable
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'pantry_item_id', i.pantry_item_id,
           'food_id',        i.food_id,
           'name',           i.name,
           'added_on',       i.added_on) order by lower(i.name)), '[]')
    from public.pantry_items i
   where i.user_id = auth.uid();
$$;

/* Adds a food. Adding one that's already there changes nothing. */
create or replace function public.add_pantry_item(p_food_id bigint, p_name text)
returns jsonb
language plpgsql
set search_path = ''
as $$
begin
  if (select count(*) from public.pantry_items where user_id = auth.uid()) >= 150 then
    raise exception 'A pantry can hold 150 items' using errcode = 'P0422';
  end if;
  insert into public.pantry_items (user_id, food_id, name)
  values (auth.uid(), p_food_id, trim(p_name))
  on conflict (user_id, food_id) do nothing;
  return public.get_pantry();
end;
$$;

create or replace function public.remove_pantry_item(p_pantry_item_id bigint)
returns jsonb
language plpgsql
set search_path = ''
as $$
begin
  delete from public.pantry_items
   where pantry_item_id = p_pantry_item_id and user_id = auth.uid();
  return public.get_pantry();
end;
$$;

-- ---------------------------------------------------------------------------
-- Recipes and plans
-- ---------------------------------------------------------------------------

/* One recipe as the app shows it. liked/saved are read from the original
   recipe when this one is a reused copy. */
create or replace function public.recipe_json(r public.recipes)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'recipe_id',    r.recipe_id,
    'name',         r.name,
    'cuisine',      r.cuisine,
    'servings',     r.servings,
    'ingredients',  r.ingredients_json,
    'steps',        r.steps_json,
    'prep_minutes', r.prep_minutes,
    'nutrition',    jsonb_build_object('kcal', r.kcal_per_serving, 'protein_g', r.protein_g,
                                       'fat_g', r.fat_g, 'carbs_g', r.carbs_g),
    'liked',        coalesce(s.liked, false),
    'saved',        coalesce(s.saved, false))
    from (select 1) one
    left join public.saved_recipes s
           on s.recipe_id = coalesce(r.origin_recipe_id, r.recipe_id)
          and s.user_id = auth.uid();
$$;

/* The current plan for a date (the newest one), or null. */
create or replace function public.get_meal_plan(p_date date)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'plan_id',   p.plan_id,
    'plan_date', p.plan_date,
    'target',    jsonb_build_object('kcal', p.target_kcal, 'protein_g', p.target_protein_g,
                                    'fat_g', p.target_fat_g, 'carbs_g', p.target_carbs_g),
    'totals',    jsonb_build_object('kcal', p.total_kcal, 'protein_g', p.total_protein_g,
                                    'fat_g', p.total_fat_g, 'carbs_g', p.total_carbs_g),
    'meals',     (select jsonb_agg(jsonb_build_object('slot', e.slot, 'position', e.position,
                                                      'recipe', public.recipe_json(r))
                                   order by array_position(array['breakfast', 'lunch', 'dinner', 'snack'], e.slot), e.position)
                    from public.meal_plan_entries e
                    join public.recipes r on r.recipe_id = e.recipe_id
                   where e.plan_id = p.plan_id))
    from public.meal_plans p
   where p.user_id = auth.uid() and p.plan_date = p_date
   order by p.created_at desc, p.plan_id desc
   limit 1;
$$;

create or replace function public.get_recipe(p_recipe_id bigint)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select public.recipe_json(r)
    from public.recipes r
   where r.recipe_id = p_recipe_id and r.user_id = auth.uid();
$$;

create or replace function public.get_saved_recipes()
returns jsonb
language sql
stable
set search_path = ''
as $$
  select coalesce(jsonb_agg(public.recipe_json(r) order by s.saved_on desc, r.recipe_id desc), '[]')
    from public.saved_recipes s
    join public.recipes r on r.recipe_id = s.recipe_id
   where s.user_id = auth.uid();
$$;

/* Sets the like and save marks. Both false removes the row. Returns the
   recipe, or null when it isn't one of the user's. */
create or replace function public.mark_recipe(p_recipe_id bigint, p_liked boolean, p_saved boolean)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_origin bigint;
begin
  select coalesce(r.origin_recipe_id, r.recipe_id) into v_origin
    from public.recipes r
   where r.recipe_id = p_recipe_id and r.user_id = auth.uid();
  if v_origin is null then
    return null;
  end if;

  if p_liked or p_saved then
    insert into public.saved_recipes (user_id, recipe_id, liked, saved)
    values (auth.uid(), v_origin, p_liked, p_saved)
    on conflict (user_id, recipe_id) do update set liked = excluded.liked, saved = excluded.saved;
  else
    delete from public.saved_recipes where user_id = auth.uid() and recipe_id = v_origin;
  end if;
  return public.get_recipe(p_recipe_id);
end;
$$;

/* Liked and saved recipes that generate-meals may reuse for a date, with the
   slot each was written for. Recipes eaten on that date or in the 2 days
   before are left out, so days don't repeat and "generate again" gives
   something new. Longest-unused first. */
create or replace function public.reusable_recipes(p_date date)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with used as (
    select coalesce(r.origin_recipe_id, r.recipe_id) as recipe_id,
           max(p.plan_date) as last_used,
           (array_agg(e.slot order by p.created_at))[1] as slot
      from public.meal_plan_entries e
      join public.meal_plans p on p.plan_id = e.plan_id
      join public.recipes r on r.recipe_id = e.recipe_id
     where p.user_id = auth.uid()
     group by coalesce(r.origin_recipe_id, r.recipe_id)
  )
  select coalesce(jsonb_agg(public.recipe_json(r) || jsonb_build_object('slot', u.slot)
                            order by u.last_used, r.recipe_id), '[]')
    from public.saved_recipes s
    join public.recipes r on r.recipe_id = s.recipe_id
    join used u on u.recipe_id = s.recipe_id
   where s.user_id = auth.uid()
     and u.last_used < p_date - 2;
$$;

-- ---------------------------------------------------------------------------
-- save_meal_plan, updated: a meal's recipe may carry "origin_recipe_id" when
-- it is a reused copy of a saved recipe. Everything else is as in M3.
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

  for v_meal in select value from jsonb_array_elements(p_plan -> 'meals') loop
    v_recipe := v_meal -> 'recipe';

    insert into public.recipes (
      user_id, name, cuisine, servings, ingredients_json, steps_json, prep_minutes,
      kcal_per_serving, protein_g, fat_g, carbs_g, source, model, origin_recipe_id)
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
      v_recipe ->> 'model',
      -- Only accept an origin that is one of the user's own recipes
      (select r.recipe_id from public.recipes r
        where r.recipe_id = (v_recipe ->> 'origin_recipe_id')::bigint and r.user_id = v_user))
    returning recipe_id into v_recipe_id;

    insert into public.meal_plan_entries (plan_id, slot, position, recipe_id, servings)
    values (
      v_plan_id,
      v_meal ->> 'slot',
      coalesce((v_meal ->> 'position')::smallint, 1),
      v_recipe_id,
      coalesce((v_meal ->> 'servings')::numeric, 1));
  end loop;

  perform public.finish_meal_generation(p_generation_id, coalesce((p_plan ->> 'ai_calls')::integer, 0));

  return v_plan_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Who may run what. Postgres lets everyone run a new function by default, so
-- take that away first, then grant (create or replace keeps earlier grants).
-- ---------------------------------------------------------------------------
revoke execute on function
  public.get_account(), public.save_profile(jsonb, date), public.save_settings(jsonb), public.save_preferences(jsonb),
  public.get_pantry(), public.add_pantry_item(bigint, text), public.remove_pantry_item(bigint),
  public.recipe_json(public.recipes), public.get_meal_plan(date), public.get_recipe(bigint),
  public.get_saved_recipes(), public.mark_recipe(bigint, boolean, boolean), public.reusable_recipes(date),
  public.search_foods(text, integer), public.foods_by_id(bigint[])
from public, anon, authenticated;

grant execute on function
  public.get_account(), public.save_profile(jsonb, date), public.save_settings(jsonb), public.save_preferences(jsonb),
  public.get_pantry(), public.add_pantry_item(bigint, text), public.remove_pantry_item(bigint),
  public.recipe_json(public.recipes), public.get_meal_plan(date), public.get_recipe(bigint),
  public.get_saved_recipes(), public.mark_recipe(bigint, boolean, boolean), public.reusable_recipes(date)
to authenticated;

grant execute on function public.search_foods(text, integer), public.foods_by_id(bigint[]) to service_role;
