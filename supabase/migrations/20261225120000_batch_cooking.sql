-- Batch cooking (docs/product-spec.md): cook one recipe once, and set its
-- portions aside for chosen days and meal slots.
--
-- batch_cooks     one cook-up of a recipe
-- batch_portions  where each portion goes; one portion per person per slot
--
-- A portion isn't tied to a plan: it waits for its day. When that day is
-- planned, generate-meals reads the portions, keeps them as they are, and only
-- fills the other slots.

create table public.batch_cooks (
  batch_id    bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  recipe_id   bigint not null references public.recipes (recipe_id) on delete cascade,
  cooked_on   date not null,
  created_at  timestamptz not null default now(),
  -- Lets batch_portions check that a portion and its batch belong to the same user
  unique (batch_id, user_id)
);
create index batch_cooks_user_idx on public.batch_cooks (user_id);
create index batch_cooks_recipe_idx on public.batch_cooks (recipe_id);

create table public.batch_portions (
  batch_id   bigint not null,
  user_id    uuid not null default auth.uid(),
  eat_on     date not null,
  slot       text not null check (slot in ('breakfast', 'lunch', 'dinner', 'snack')),
  position   smallint not null default 1 check (position between 1 and 9),
  -- A slot can hold only one portion, whichever batch it comes from
  primary key (user_id, eat_on, slot, position),
  foreign key (batch_id, user_id) references public.batch_cooks (batch_id, user_id) on delete cascade
);
create index batch_portions_batch_idx on public.batch_portions (batch_id, user_id);

-- The column has been there since M3, waiting for this table. A plan outlives
-- its batch: the meal then becomes an ordinary one.
alter table public.meal_plan_entries
  add constraint meal_plan_entries_batch_fkey
  foreign key (batch_id) references public.batch_cooks (batch_id) on delete set null;
create index meal_plan_entries_batch_idx on public.meal_plan_entries (batch_id);

alter table public.batch_cooks    enable row level security;
alter table public.batch_portions enable row level security;

-- A user can only batch cook a recipe that is theirs
create policy batch_cooks_own on public.batch_cooks for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid())
          and exists (select 1 from public.recipes r
                       where r.recipe_id = batch_cooks.recipe_id
                         and r.user_id = (select auth.uid())));
create policy batch_portions_own on public.batch_portions for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.batch_cooks, public.batch_portions from anon;
grant select, insert, update, delete on public.batch_cooks, public.batch_portions to authenticated;

-- ---------------------------------------------------------------------------
-- The functions behind the endpoints
-- ---------------------------------------------------------------------------

/* Batches with a portion on or after a date, soonest first. Every portion of
   the batch is listed, the eaten ones too. */
create function public.get_batches(p_from date)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'batch_id',  b.batch_id,
           'cooked_on', b.cooked_on,
           'recipe',    public.recipe_json(r),
           'portions',  p.portions) order by p.next_on, b.batch_id), '[]')
    from public.batch_cooks b
    join public.recipes r on r.recipe_id = b.recipe_id
    join lateral (
      select jsonb_agg(jsonb_build_object('eat_on', x.eat_on, 'slot', x.slot, 'position', x.position)
                       order by x.eat_on, array_position(array['breakfast', 'lunch', 'dinner', 'snack'], x.slot), x.position)
               as portions,
             min(x.eat_on) filter (where x.eat_on >= p_from) as next_on
        from public.batch_portions x
       where x.batch_id = b.batch_id) p on p.next_on is not null
   where b.user_id = auth.uid();
$$;

/* Saves a batch and its portions: [{"eat_on": "2026-12-28", "slot": "lunch"}, ...].
   Returns its id, or null when the recipe isn't one of the user's. A slot that
   already has a portion raises unique_violation, and nothing is saved. */
create function public.create_batch(p_recipe_id bigint, p_cooked_on date, p_portions jsonb)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  v_batch_id bigint;
begin
  if jsonb_array_length(p_portions) not between 1 and 12 then
    raise exception 'A batch has 1 to 12 portions' using errcode = '22023';
  end if;
  if not exists (select 1 from public.recipes r where r.recipe_id = p_recipe_id and r.user_id = auth.uid()) then
    return null;
  end if;

  insert into public.batch_cooks (user_id, recipe_id, cooked_on)
  values (auth.uid(), p_recipe_id, p_cooked_on)
  returning batch_id into v_batch_id;

  insert into public.batch_portions (batch_id, user_id, eat_on, slot, position)
  select v_batch_id, auth.uid(), x.eat_on, x.slot, coalesce(x.position, 1)
    from jsonb_to_recordset(p_portions) as x(eat_on date, slot text, position smallint);

  return v_batch_id;
end;
$$;

/* Removes a batch and the portions still to come. Plans already made keep their meals. */
create function public.delete_batch(p_batch_id bigint)
returns boolean
language plpgsql
set search_path = ''
as $$
begin
  delete from public.batch_cooks where batch_id = p_batch_id and user_id = auth.uid();
  return found;
end;
$$;

/* The portions set aside for one day, for generate-meals. */
create function public.batch_portions_on(p_date date)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'slot', x.slot, 'position', x.position, 'batch_id', x.batch_id,
           'recipe', public.recipe_json(r)) order by x.slot, x.position), '[]')
    from public.batch_portions x
    join public.batch_cooks b on b.batch_id = x.batch_id
    join public.recipes r on r.recipe_id = b.recipe_id
   where x.user_id = auth.uid() and x.eat_on = p_date;
$$;

revoke execute on function
  public.get_batches(date), public.create_batch(bigint, date, jsonb), public.delete_batch(bigint),
  public.batch_portions_on(date)
from public, anon, authenticated;
grant execute on function
  public.get_batches(date), public.create_batch(bigint, date, jsonb), public.delete_batch(bigint),
  public.batch_portions_on(date)
to authenticated;

/* The current plan for a date (the newest one), or null. Updated: each meal has
   "batch" (null, or the batch it is a portion of). */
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
                                                      'recipe', public.recipe_json(r),
                                                      'batch', case when b.batch_id is not null then
                                                        jsonb_build_object('batch_id', b.batch_id, 'cooked_on', b.cooked_on)
                                                      end)
                                   order by array_position(array['breakfast', 'lunch', 'dinner', 'snack'], e.slot), e.position)
                    from public.meal_plan_entries e
                    join public.recipes r on r.recipe_id = e.recipe_id
                    left join public.batch_cooks b on b.batch_id = e.batch_id
                   where e.plan_id = p.plan_id))
    from public.meal_plans p
   where p.user_id = auth.uid() and p.plan_date = p_date
   order by p.created_at desc, p.plan_id desc
   limit 1;
$$;

-- ---------------------------------------------------------------------------
-- save_meal_plan, updated: a kept meal may carry "batch_id" when it is a batch
-- portion. Its slot is then locked. Everything else is as before.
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
  v_batch_id   bigint;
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
    if v_meal ? 'recipe_id' then
      -- A meal that stays: point at the user's own recipe again
      select r.recipe_id into v_recipe_id
        from public.recipes r
       where r.recipe_id = (v_meal ->> 'recipe_id')::bigint and r.user_id = v_user;
      if v_recipe_id is null then
        raise exception 'Recipe % is not one of the user''s', v_meal ->> 'recipe_id' using errcode = 'P0404';
      end if;
    else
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
    end if;

    -- Only one of the user's own batches counts
    select b.batch_id into v_batch_id
      from public.batch_cooks b
     where b.batch_id = (v_meal ->> 'batch_id')::bigint and b.user_id = v_user;

    insert into public.meal_plan_entries (plan_id, slot, position, recipe_id, servings, batch_id, locked)
    values (
      v_plan_id,
      v_meal ->> 'slot',
      coalesce((v_meal ->> 'position')::smallint, 1),
      v_recipe_id,
      coalesce((v_meal ->> 'servings')::numeric, 1),
      v_batch_id,
      v_batch_id is not null);
  end loop;

  perform public.finish_meal_generation(p_generation_id, coalesce((p_plan ->> 'ai_calls')::integer, 0));

  return v_plan_id;
end;
$$;
