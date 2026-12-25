-- Tests for batch cooking (batch_cooks, batch_portions and their functions).
-- Safe to run against the real database: everything is rolled back at the end.
-- Success = a result row saying "All batch cooking tests passed".

begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000e5', 'batch-test-a@example.com'),
  ('00000000-0000-0000-0000-0000000000f6', 'batch-test-b@example.com');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e5","role":"authenticated"}', true);
set local role authenticated;

do $$
declare
  v_plan    jsonb := '{
    "plan_date": "2026-12-25",
    "target": {"kcal": 2000, "protein_g": 150, "fat_g": 60, "carbs_g": 215},
    "totals": {"kcal": 2000, "protein_g": 150, "fat_g": 60, "carbs_g": 215}, "ai_calls": 1,
    "meals": [{"slot": "dinner", "position": 1, "recipe": {"name": "Chilli", "servings": 1, "ingredients": [], "steps": [],
      "prep_minutes": 40, "kcal_per_serving": 600, "protein_g": 40, "fat_g": 20, "carbs_g": 60}}]}';
  v         jsonb;
  v_recipe  bigint;
  v_batch   bigint;
begin
  perform public.save_meal_plan(public.start_meal_generation(10), v_plan);
  v := public.get_meal_plan('2026-12-25') -> 'meals' -> 0;
  assert v -> 'batch' = 'null'::jsonb, 'an ordinary meal is not from a batch';
  v_recipe := (v -> 'recipe' ->> 'recipe_id')::bigint;

  v_batch := public.create_batch(v_recipe, '2026-12-25',
    '[{"eat_on": "2026-12-27", "slot": "lunch"}, {"eat_on": "2026-12-26", "slot": "lunch"}, {"eat_on": "2026-12-26", "slot": "breakfast"}]');
  v := public.get_batches('2026-12-26');
  assert jsonb_array_length(v) = 1 and v -> 0 ->> 'cooked_on' = '2026-12-25', 'the batch is listed';
  assert v -> 0 -> 'recipe' ->> 'name' = 'Chilli', 'with its recipe';
  assert v -> 0 -> 'portions' -> 0 ->> 'slot' = 'breakfast' and v -> 0 -> 'portions' -> 2 ->> 'eat_on' = '2026-12-27',
         'portions are in the order they are eaten';
  assert jsonb_array_length(public.get_batches('2026-12-28')) = 0, 'a finished batch is not listed';

  -- One portion per slot, and all or nothing
  begin
    perform public.create_batch(v_recipe, '2026-12-25', '[{"eat_on": "2026-12-28", "slot": "lunch"}, {"eat_on": "2026-12-27", "slot": "lunch"}]');
    assert false, 'a slot can only hold one portion';
  exception when unique_violation then null;
  end;
  assert public.batch_portions_on('2026-12-28') = '[]'::jsonb, 'a refused batch leaves nothing behind';
  begin
    perform public.create_batch(v_recipe, '2026-12-25', '[]');
    assert false, 'a batch needs a portion';
  exception when invalid_parameter_value then null;
  end;

  -- Planning the day: the portion is kept, locked and linked to its batch
  v := public.batch_portions_on('2026-12-27');
  assert jsonb_array_length(v) = 1 and (v -> 0 ->> 'batch_id')::bigint = v_batch, 'the day''s portion is found';
  v_plan := jsonb_set(jsonb_set(v_plan, '{plan_date}', '"2026-12-27"'), '{meals,1}',
    jsonb_build_object('slot', 'lunch', 'position', 1, 'recipe_id', v_recipe, 'batch_id', v_batch));
  perform public.save_meal_plan(public.start_meal_generation(10), v_plan);
  v := public.get_meal_plan('2026-12-27') -> 'meals';
  assert (v -> 0 -> 'batch' ->> 'batch_id')::bigint = v_batch and v -> 0 -> 'batch' ->> 'cooked_on' = '2026-12-25', 'lunch is a batch portion';
  assert v -> 1 -> 'batch' = 'null'::jsonb, 'dinner is not';
  assert (select count(*) from public.meal_plan_entries where locked) = 1, 'the portion''s slot is locked';
  perform set_config('test.recipe', v_recipe::text, true);
  perform set_config('test.batch', v_batch::text, true);
end $$;

-- As user B: none of A's data
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f6","role":"authenticated"}', true);
do $$
declare
  v_batch bigint := current_setting('test.batch')::bigint;
begin
  assert public.get_batches('2026-12-01') = '[]'::jsonb and public.batch_portions_on('2026-12-27') = '[]'::jsonb, 'B must not see A''s batches';
  assert not public.delete_batch(v_batch), 'B can''t delete A''s batch';
  assert public.create_batch(current_setting('test.recipe')::bigint, '2026-12-25', '[{"eat_on": "2026-12-27", "slot": "lunch"}]') is null,
         'B can''t batch cook A''s recipe';
  begin
    insert into public.batch_portions (batch_id, eat_on, slot) values (v_batch, '2026-12-29', 'lunch');
    assert false, 'B can''t add a portion to A''s batch';
  exception when foreign_key_violation then null;
  end;
end $$;

-- Back as A: removing the batch keeps the plan
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e5","role":"authenticated"}', true);
do $$
declare
  v jsonb;
begin
  assert public.delete_batch(current_setting('test.batch')::bigint), 'A can delete the batch';
  assert public.get_batches('2026-12-01') = '[]'::jsonb and public.batch_portions_on('2026-12-26') = '[]'::jsonb, 'its portions go too';
  v := public.get_meal_plan('2026-12-27') -> 'meals';
  assert jsonb_array_length(v) = 2 and v -> 0 -> 'batch' = 'null'::jsonb, 'the plan keeps the meal, as an ordinary one';
  perform public.create_batch(current_setting('test.recipe')::bigint, '2026-12-25', '[{"eat_on": "2026-12-29", "slot": "lunch"}]');
end $$;

-- Deleting a user takes their batches with them
reset role;
do $$
begin
  delete from auth.users where id = '00000000-0000-0000-0000-0000000000e5';
  assert not exists (select 1 from public.batch_cooks where user_id = '00000000-0000-0000-0000-0000000000e5'), 'A''s batches should be gone';
end $$;

select 'All batch cooking tests passed' as result;

rollback;
