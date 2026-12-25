-- Tests for the M4 tables and functions (profile, preferences, pantry, saved recipes).
-- Safe to run against the real database: everything is rolled back at the end.
-- Success = a result row saying "All app data tests passed".

begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000c3', 'm4-test-a@example.com'),
  ('00000000-0000-0000-0000-0000000000d4', 'm4-test-b@example.com');

-- ---------------------------------------------------------------------------
-- Food search (as the backend)
-- ---------------------------------------------------------------------------
do $$
declare
  v_first text;
  v_count integer;
begin
  select name into v_first from public.search_foods('rolled oa', 5) limit 1;
  assert v_first = 'rolled oat', format('"rolled oa" should suggest rolled oat first, got %s', v_first);
  select name into v_first from public.search_foods('Rolled oats ', 5) limit 1;
  assert v_first = 'rolled oats', format('a whole name should come back as typed, got %s', v_first);
  select count(*) into v_count from public.search_foods('brocoli', 5) where name ilike '%broccoli%';
  assert v_count > 0, 'a typo should still find broccoli';
  select count(*) into v_count from public.search_foods('chicken', 8);
  assert v_count = 8, 'the limit should apply';
  select count(*) - count(distinct food_id) into v_count from public.search_foods('chicken', 25);
  assert v_count = 0, 'each food should appear once';
  select count(*) into v_count from public.search_foods('%%', 8);
  assert v_count = 0, 'wildcards should not match everything';
end $$;

-- A few foods to use below (user roles can't read the foods table)
select set_config('test.oats', (select food_id::text from public.match_ingredient('rolled oats', 1)), true),
       set_config('test.milk', (select food_id::text from public.match_ingredient('milk', 1)), true);

-- ---------------------------------------------------------------------------
-- As user A
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c3","role":"authenticated"}', true);
set local role authenticated;

do $$
begin
  perform public.search_foods('oats', 5);
  assert false, 'users must not be able to run search_foods directly';
exception when insufficient_privilege then null;
end $$;

-- Profile, weight log and settings
do $$
declare
  v jsonb;
  v_profile jsonb := '{"units":"metric","sex":"male","birth_date":"1990-01-01","height_cm":180,"weight_kg":80,
                       "activity":"moderate","goal":{"type":"lose_fat","goal_weight_kg":75,"goal_date":"2027-06-01"}}';
begin
  v := public.get_account();
  assert v -> 'profile' = 'null'::jsonb, 'a new user has no profile';
  assert v -> 'settings' ->> 'meals_per_day' = '3', 'settings have defaults';
  assert v -> 'preferences' -> 'exclude_group' = '[]'::jsonb, 'preferences start empty';

  v := public.save_profile(v_profile, date '2026-12-20');
  assert v -> 'profile' ->> 'weighed_on' = '2026-12-20', 'the first weight is logged today';
  assert (v -> 'profile' ->> 'weight_kg')::numeric = 80, 'the weight comes back';
  assert v -> 'profile' -> 'goal' ->> 'goal_date' = '2027-06-01', 'the goal comes back';

  -- Same weight later: the weigh-in date stays, so the calorie target stays steady
  v := public.save_profile(v_profile, date '2026-12-25');
  assert v -> 'profile' ->> 'weighed_on' = '2026-12-20', 'an unchanged weight keeps its date';

  v := public.save_profile(v_profile || '{"weight_kg":79,"custom_macros":{"protein_g":160,"fat_g":70,"carbs_g":250}}', date '2026-12-26');
  assert v -> 'profile' ->> 'weighed_on' = '2026-12-26', 'a new weight is logged today';
  assert (v -> 'profile' -> 'custom_macros' ->> 'fat_g')::numeric = 70, 'custom macros are saved';
  assert (select count(*) from public.weight_log) = 2, 'both weights are kept';

  v := public.save_settings('{"meals_per_day":2,"snacks_per_day":0,"units":"imperial"}');
  assert v -> 'settings' ->> 'meals_per_day' = '2' and v -> 'settings' ->> 'snacks_per_day' = '0'
     and v -> 'profile' ->> 'units' = 'imperial', 'settings are saved';

  begin
    perform public.save_profile(v_profile || '{"goal":{"type":"lose_fat"}}', date '2026-12-26');
    assert false, 'a fat loss goal needs a weight and a date';
  exception when check_violation then null;
  end;
end $$;

-- The weight log: a weigh-in always saves, whatever it does to the goal
do $$
declare
  v jsonb;
begin
  -- 79 kg to 75 kg by 1 June was fine; at 140 kg that date is far from safe
  v := public.log_weight(140, date '2027-05-30');
  assert (v -> 'account' -> 'profile' ->> 'weight_kg')::numeric = 140, 'the new weight is the current one';
  assert v -> 'account' -> 'profile' -> 'goal' ->> 'goal_date' = '2027-06-01', 'the goal is left alone';
  assert v -> 'weights' -> 0 ->> 'logged_on' = '2027-05-30' and jsonb_array_length(v -> 'weights') = 3, 'newest first';

  v := public.log_weight(79.5, date '2026-12-28');
  assert v -> 'weights' -> 0 = '{"logged_on": "2026-12-28", "weight_kg": 79.50}'::jsonb, 'a future weigh-in never hides today''s';
  v := public.log_weight(79.4, date '2026-12-28');
  assert jsonb_array_length(v -> 'weights') = 3 and (v -> 'weights' -> 0 ->> 'weight_kg')::numeric = 79.4,
         'weighing in again the same day replaces the first';
  v := public.log_weight(79.4, date '2026-12-29');
  assert v -> 'account' -> 'profile' ->> 'weighed_on' = '2026-12-29', 'an unchanged weight counts as a new weigh-in';

  begin
    perform public.log_weight(8, date '2026-12-29');
    assert false, 'an impossible weight must be refused';
  exception when check_violation then null;
  end;
end $$;

-- Preferences are replaced as a whole
do $$
declare
  v jsonb;
begin
  perform public.save_preferences('{"cuisine_like":["Thai","Thai"],"cuisine_dislike":[],"exclude_food":["mushroom"],"exclude_group":["lactose"]}');
  v := public.save_preferences('{"cuisine_like":["Italian"],"cuisine_dislike":["French"],"exclude_food":[" ","coriander"],"exclude_group":[]}') -> 'preferences';
  assert v = '{"cuisine_like":["Italian"],"cuisine_dislike":["French"],"exclude_food":["coriander"],"exclude_group":[]}'::jsonb,
         format('preferences should be replaced, got %s', v);
end $$;

-- Pantry
do $$
declare
  v jsonb;
begin
  perform public.add_pantry_item(current_setting('test.oats')::bigint, 'rolled oats');
  perform public.add_pantry_item(current_setting('test.oats')::bigint, 'oats again');
  v := public.add_pantry_item(current_setting('test.milk')::bigint, 'milk');
  assert jsonb_array_length(v) = 2, 'the same food is only added once';
  assert v -> 0 ->> 'name' = 'milk' and v -> 1 ->> 'name' = 'rolled oats', 'sorted by name, first name kept';
  v := public.remove_pantry_item((v -> 0 ->> 'pantry_item_id')::bigint);
  assert jsonb_array_length(v) = 1, 'an item can be removed';
end $$;

-- Plans, likes, saves and reuse
do $$
declare
  v_plan    jsonb := '{
    "plan_date": "2026-12-20",
    "target": {"kcal": 2000, "protein_g": 150, "fat_g": 60, "carbs_g": 215},
    "totals": {"kcal": 1990, "protein_g": 150, "fat_g": 60, "carbs_g": 210}, "ai_calls": 1,
    "meals": [
      {"slot": "snack", "position": 1, "recipe": {"name": "Banana", "servings": 1, "ingredients": [], "steps": [],
        "prep_minutes": 0, "kcal_per_serving": 100, "protein_g": 1, "fat_g": 0, "carbs_g": 25}},
      {"slot": "breakfast", "position": 1, "recipe": {"name": "Oats", "servings": 1, "ingredients": [{"name":"rolled oats","grams":60}],
        "steps": ["Cook"], "prep_minutes": 5, "kcal_per_serving": 500, "protein_g": 20, "fat_g": 10, "carbs_g": 80}}]}';
  v         jsonb;
  v_recipe  bigint;
  v_copy    bigint;
  v_swap    jsonb;
begin
  assert public.get_meal_plan('2026-12-20') is null, 'no plan yet';
  perform public.save_meal_plan(public.start_meal_generation(10), v_plan);
  v := public.get_meal_plan('2026-12-20');
  assert v -> 'meals' -> 0 ->> 'slot' = 'breakfast' and v -> 'meals' -> 1 ->> 'slot' = 'snack', 'meals are in day order';
  v_recipe := (v -> 'meals' -> 0 -> 'recipe' ->> 'recipe_id')::bigint;

  v := public.mark_recipe(v_recipe, true, false);
  assert (v ->> 'liked')::boolean and not (v ->> 'saved')::boolean, 'liking a recipe';
  assert jsonb_array_length(public.get_saved_recipes()) = 1, 'a liked recipe is in the list';

  assert jsonb_array_length(public.reusable_recipes('2026-12-22')) = 0, 'not reused within 2 days';
  v := public.reusable_recipes('2026-12-23');
  assert v -> 0 ->> 'slot' = 'breakfast' and (v -> 0 ->> 'recipe_id')::bigint = v_recipe, 'reusable after 2 days';

  -- Reuse it: the copy shows the original's like, and marking the copy marks the original
  v_plan := jsonb_set(v_plan, '{plan_date}', '"2026-12-23"');
  v_plan := jsonb_set(v_plan, '{meals,1,recipe,origin_recipe_id}', to_jsonb(v_recipe));
  perform public.save_meal_plan(public.start_meal_generation(10), v_plan);
  v := public.get_meal_plan('2026-12-23');
  v_copy := (v -> 'meals' -> 0 -> 'recipe' ->> 'recipe_id')::bigint;
  assert v_copy <> v_recipe and (v -> 'meals' -> 0 -> 'recipe' ->> 'liked')::boolean, 'the reused copy shows as liked';
  assert jsonb_array_length(public.reusable_recipes('2026-12-24')) = 0, 'using the copy counts as using the original';
  perform public.mark_recipe(v_copy, false, false);
  assert jsonb_array_length(public.get_saved_recipes()) = 0, 'unliking the copy unlikes the original';
  perform public.mark_recipe(v_recipe, true, true);

  -- The newest plan for a date wins
  perform public.save_meal_plan(public.start_meal_generation(10), jsonb_set(v_plan, '{totals,kcal}', '2010'));
  assert (public.get_meal_plan('2026-12-23') -> 'totals' ->> 'kcal')::numeric = 2010, 'the newest plan is current';

  -- Swapping one meal: a new plan where the other meal is the same recipe, like included
  v := public.get_meal_plan('2026-12-23');
  v_copy := (v -> 'meals' -> 0 -> 'recipe' ->> 'recipe_id')::bigint;
  v_swap := jsonb_set(v_plan, '{meals}', jsonb_build_array(
    jsonb_build_object('slot', 'breakfast', 'position', 1, 'recipe_id', v_copy),
    jsonb_set(v_plan -> 'meals' -> 0, '{slot}', '"snack"') #- '{recipe,origin_recipe_id}'));
  perform public.save_meal_plan(public.start_meal_generation(10), v_swap);
  v := public.get_meal_plan('2026-12-23');
  assert (v -> 'meals' -> 0 -> 'recipe' ->> 'recipe_id')::bigint = v_copy, 'the kept meal is the same recipe';
  assert (v -> 'meals' -> 0 -> 'recipe' ->> 'liked')::boolean, 'the kept meal keeps its like';
  assert (v -> 'meals' -> 1 -> 'recipe' ->> 'recipe_id')::bigint <> v_copy, 'the swapped meal is a new recipe';

  -- Meals to avoid repeating: every plan for the day and the 2 days before, each name once
  assert public.recent_meal_names('2026-12-19') = '[]'::jsonb, 'a later plan is not recent';
  assert public.recent_meal_names('2026-12-22') @> to_jsonb(v_plan -> 'meals' -> 0 -> 'recipe' ->> 'name'), 'planned 2 days ago';
  v := public.recent_meal_names('2026-12-23');
  assert jsonb_array_length(v) = (select count(distinct x) from jsonb_array_elements(v) x), 'each name once';
  assert public.recent_meal_names('2026-12-26') = '[]'::jsonb, 'planned 3 days ago is not recent';
  perform set_config('test.recipe', v_recipe::text, true);
end $$;

-- ---------------------------------------------------------------------------
-- As user B: none of A's data
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d4","role":"authenticated"}', true);

do $$
begin
  assert public.get_account() -> 'profile' = 'null'::jsonb, 'B must not see A''s profile';
  assert public.get_weight_log() = '[]'::jsonb, 'B must not see A''s weights';
  assert public.get_pantry() = '[]'::jsonb, 'B must not see A''s pantry';
  assert public.get_meal_plan('2026-12-23') is null, 'B must not see A''s plan';
  assert public.recent_meal_names('2026-12-23') = '[]'::jsonb, 'B must not see A''s meal names';
  assert public.get_recipe(current_setting('test.recipe')::bigint) is null, 'B must not see A''s recipe';
  assert public.mark_recipe(current_setting('test.recipe')::bigint, true, true) is null, 'B can''t save A''s recipe';
  begin
    perform public.save_meal_plan(null, jsonb_build_object(
      'plan_date', '2026-12-23',
      'target', '{"kcal": 2000, "protein_g": 150, "fat_g": 60, "carbs_g": 215}'::jsonb,
      'totals', '{"kcal": 2000, "protein_g": 150, "fat_g": 60, "carbs_g": 215}'::jsonb,
      'meals', jsonb_build_array(jsonb_build_object(
        'slot', 'lunch', 'recipe_id', current_setting('test.recipe')::bigint))));
    assert false, 'B must not plan A''s recipe';
  exception when sqlstate 'P0404' then
    null;
  end;
  assert (select count(*) from public.weight_log) + (select count(*) from public.user_preferences)
       + (select count(*) from public.saved_recipes) = 0, 'B must not see A''s rows';
  begin
    insert into public.pantry_items (user_id, food_id, name)
    values ('00000000-0000-0000-0000-0000000000c3', current_setting('test.oats')::bigint, 'sneaky');
    assert false, 'B must not add to A''s pantry';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;

-- ---------------------------------------------------------------------------
-- Deleting a user (as the dashboard does) removes all their data
-- ---------------------------------------------------------------------------
do $$
declare
  v_user uuid := '00000000-0000-0000-0000-0000000000c3';
begin
  assert exists (select 1 from public.meal_plan_entries e join public.meal_plans p using (plan_id)
                  where p.user_id = v_user), 'A should have a meal plan before the delete';
  delete from auth.users where id = v_user;
  assert not exists (select 1 from public.meal_plans where user_id = v_user), 'A''s plans should be gone';
  assert not exists (select 1 from public.recipes where user_id = v_user), 'A''s recipes should be gone';
  assert not exists (select 1 from public.meal_plan_entries
                      where recipe_id = current_setting('test.recipe')::bigint), 'A''s plan entries should be gone';
end $$;

select 'All app data tests passed' as result;

rollback;
