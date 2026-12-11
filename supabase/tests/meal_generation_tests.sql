-- Tests for the M3 meal generation tables and functions.
-- Safe to run against the real database: everything happens inside a
-- transaction that is rolled back at the end (two made-up users included).
-- Paste it into the Supabase SQL editor and press Run. Success = a result row
-- saying "All meal generation tests passed"; a failure stops with the failing check.
--
-- To act as a signed-in user, the test sets the same settings Supabase sets
-- for a real request (request.jwt.claims) and switches to the authenticated role.

begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'm3-test-a@example.com'),
  ('00000000-0000-0000-0000-0000000000b2', 'm3-test-b@example.com');

-- ---------------------------------------------------------------------------
-- match_ingredients (as the backend, which uses service_role)
-- ---------------------------------------------------------------------------
do $$
declare
  r record;
  n integer := 0;
begin
  for r in select * from public.match_ingredients(array['rolled oats', 'zzzz not a food', 'egg']) loop
    n := n + 1;
    if n = 1 then
      assert r.name = 'rolled oats' and r.food_id is not null, 'rolled oats should match a food';
    elsif n = 2 then
      assert r.food_id is null, 'nonsense should have no confident match';
    else
      assert r.food_id is not null, 'egg should match a food';
      assert r.each_g is not null, 'egg should know the weight of one egg';
    end if;
  end loop;
  assert n = 3, 'match_ingredients should return one row per name, in order';
end $$;

-- ---------------------------------------------------------------------------
-- From here on, act as user A
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;

-- The app's users can't call the food lookup directly
do $$
begin
  perform public.match_ingredients(array['oats']);
  assert false, 'authenticated users must not be able to run match_ingredients';
exception when insufficient_privilege then
  null;  -- expected
end $$;

-- Save a plan through the same functions the Edge Function uses
do $$
declare
  v_gen   bigint;
  v_plan  bigint;
  v_count integer;
begin
  v_gen := public.start_meal_generation(10);
  assert v_gen is not null, 'start_meal_generation should return an id';

  v_plan := public.save_meal_plan(v_gen, '{
    "plan_date": "2026-12-12",
    "target": {"kcal": 2000, "protein_g": 150, "fat_g": 60, "carbs_g": 215},
    "totals": {"kcal": 1990, "protein_g": 140, "fat_g": 62, "carbs_g": 210},
    "ai_calls": 1,
    "meals": [
      {"slot": "breakfast", "position": 1, "servings": 1,
       "recipe": {"name": "Oats", "cuisine": "Australian", "servings": 1,
                  "ingredients": [{"name": "rolled oats", "food_id": 1, "food_name": "Oats", "grams": 60}],
                  "steps": ["Cook the oats"], "prep_minutes": 5,
                  "kcal_per_serving": 500, "protein_g": 20, "fat_g": 10, "carbs_g": 80,
                  "model": "test"}},
      {"slot": "snack", "position": 1, "servings": 1,
       "recipe": {"name": "Banana", "cuisine": null, "servings": 1,
                  "ingredients": [{"name": "banana", "food_id": 2, "food_name": "Banana", "grams": 120}],
                  "steps": ["Peel"], "prep_minutes": 0,
                  "kcal_per_serving": 100, "protein_g": 1, "fat_g": 0, "carbs_g": 25,
                  "model": "test"}}
    ]}'::jsonb);
  assert v_plan is not null, 'save_meal_plan should return a plan id';

  select count(*) into v_count from public.meal_plan_entries where plan_id = v_plan;
  assert v_count = 2, 'the plan should have 2 entries';

  select count(*) into v_count from public.recipes;
  assert v_count = 2, 'user A should see their 2 recipes';

  select count(*) into v_count from public.meal_generations where status = 'succeeded' and ai_calls = 1;
  assert v_count = 1, 'the generation should be marked succeeded';
end $$;

-- Users can't write the generation log directly (so they can't dodge the limit)
do $$
begin
  delete from public.meal_generations;
  assert false, 'deleting from meal_generations should be refused';
exception when insufficient_privilege then
  null;
end $$;

-- A failed attempt is logged as failed
do $$
declare
  v_gen bigint;
  v_err text;
begin
  v_gen := public.start_meal_generation(10);
  perform public.fail_meal_generation(v_gen, 'AI returned bad JSON twice', 2);
  select error into v_err from public.meal_generations where generation_id = v_gen and status = 'failed';
  assert v_err = 'AI returned bad JSON twice', 'the failure reason should be saved';
end $$;

-- The daily limit: 2 attempts so far; a limit of 3 allows one more, then blocks
do $$
begin
  perform public.start_meal_generation(3);
  begin
    perform public.start_meal_generation(3);
    assert false, 'the 4th attempt should be blocked by a limit of 3';
  exception when sqlstate 'P0429' then
    null;  -- expected: "limit reached"
  end;
end $$;

-- The limit can't be raised above 10 by the caller
do $$
declare
  i integer;
begin
  -- 3 attempts so far; 7 more reaches 10
  for i in 1..7 loop
    perform public.start_meal_generation(1000);
  end loop;
  begin
    perform public.start_meal_generation(1000);
    assert false, 'the 11th attempt should be blocked even when asking for a limit of 1000';
  exception when sqlstate 'P0429' then
    null;
  end;
end $$;

-- ---------------------------------------------------------------------------
-- Now act as user B: they must see none of user A's rows
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}', true);

do $$
declare
  v_count integer;
begin
  select (select count(*) from public.recipes)
       + (select count(*) from public.meal_plans)
       + (select count(*) from public.meal_plan_entries)
       + (select count(*) from public.meal_generations)
    into v_count;
  assert v_count = 0, 'user B must not see any of user A''s rows';

  -- B has their own, separate limit
  perform public.start_meal_generation(10);
end $$;

-- B can't add an entry pointing at A's plan
do $$
declare
  v_a_plan bigint;
begin
  reset role;
  select plan_id into v_a_plan from public.meal_plans limit 1;
  set local role authenticated;
  insert into public.meal_plan_entries (plan_id, slot, position, recipe_id)
  select v_a_plan, 'dinner', 1, recipe_id from public.recipes limit 1;
  -- B has no recipes, so nothing is inserted; try with a made-up recipe id too
  begin
    insert into public.meal_plan_entries (plan_id, slot, position, recipe_id) values (v_a_plan, 'dinner', 1, 1);
    assert false, 'user B must not add entries to user A''s plan';
  exception when insufficient_privilege or foreign_key_violation then
    null;
  end;
end $$;

reset role;
select 'All meal generation tests passed' as result;

rollback;
