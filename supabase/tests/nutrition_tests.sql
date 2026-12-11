-- Tests for the M2 nutrition SQL functions, using a few made-up foods.
-- Safe to run against the real database: everything happens inside a
-- transaction that is rolled back at the end, so the real foods, rules and
-- aliases that are cleared below all come back untouched.
-- (supabase/tests/nutrition_data_checks.sql checks the real FSANZ data.)
-- Paste it into the Supabase SQL editor and press Run. Success = a result row
-- saying "All nutrition tests passed"; a failure stops with the failing check.
--
-- ASSERT is PL/pgSQL's version of a check that raises if false.

begin;

-- Start from empty tables, so the real data can't change the results.
-- The rollback at the end undoes this.
delete from public.food_aliases;
delete from public.unit_conversions;
delete from public.food_group_overrides;
delete from public.food_group_rules;
delete from public.foods;

-- Test foods with made-up keys (T...), so they can't clash with real FSANZ rows
insert into public.foods (source, source_key, name, fsanz_classification, energy_kj_per_100g, protein_g_per_100g, fat_g_per_100g, carbs_g_per_100g)
values
  ('fsanz', 'T001', 'Chicken, breast, lean flesh, raw',         '18301', 444,  23.0,  1.2,  0),
  ('fsanz', 'T002', 'Chicken, breast, lean flesh, baked',       '18302', 640,  31.0,  3.0,  0),
  ('fsanz', 'T003', 'Chicken, thigh, skinless, raw',            '18303', 520,  20.0,  5.0,  0),
  ('fsanz', 'T004', 'Milk, cow, fluid, regular fat (3.5%)',     '19101', 268,   3.4,  3.5,  4.9),
  ('fsanz', 'T005', 'Milk, cow, fluid, lactose free, regular fat', '19102', 270, 3.4, 3.5,  4.9),
  ('fsanz', 'T006', 'Oats, rolled, uncooked',                   '12101', 1590, 11.0,  8.0, 57.0),
  ('fsanz', 'T007', 'Beef, mince, regular fat, raw',            '18101', 820,  19.0, 14.0,  0);

-- Minimal rules for these tests only (the real rules are in supabase/seed/)
insert into public.food_group_rules (tag, classification_pattern, name_pattern, exclude_name_pattern) values
  ('dairy',   '^19', null, null),
  ('lactose', '^19', null, 'lactose free'),
  ('gluten',  null, '\moats?\M', null),
  ('meat',    '^18', null, null),
  ('poultry', null, '\mchicken\M', null);

do $$
declare
  v record;
  v_count integer;
begin
  -- normalise_food_name ------------------------------------------------------
  assert public.normalise_food_name('2 Chicken Thighs, skinless (Woolworths)') = 'chicken thigh skinless', 'normalise: thighs';
  assert public.normalise_food_name('500g beef mince') = 'beef mince', 'normalise: 500g';
  assert public.normalise_food_name('Tomatoes, canned') = 'tomato canned', 'normalise: tomatoes';
  assert public.normalise_food_name('Mixed berries') = 'mixed berry', 'normalise: berries';
  assert public.normalise_food_name('Hummus') = 'hummus', 'normalise: hummus keeps its s';
  assert public.normalise_food_name('Coles Organic Bananas') = 'banana', 'normalise: brands dropped';
  assert public.normalise_food_name('2 large free range eggs, finely chopped') = 'egg', 'normalise: size and prep words dropped';
  assert public.normalise_food_name('  ') is null, 'normalise: blank is null';

  -- foods: generated columns ---------------------------------------------------
  select kcal_per_100g, search_name into v from public.foods where source_key = 'T001';
  assert v.kcal_per_100g = 106.1, 'kcal = kJ / 4.184, 1 dp';
  assert v.search_name = 'chicken breast lean flesh raw', 'search_name';

  -- refresh_food_tags ----------------------------------------------------------
  perform public.refresh_food_tags();
  assert (select is_raw from public.foods where source_key = 'T001'), 'raw chicken is raw';
  assert (select is_raw from public.foods where source_key = 'T006'), 'uncooked oats are raw';
  assert not (select is_raw from public.foods where source_key = 'T002'), 'baked chicken is not raw';
  assert (select food_groups from public.foods where source_key = 'T004') = '{dairy,lactose}', 'milk: dairy + lactose';
  assert (select food_groups from public.foods where source_key = 'T005') = '{dairy}', 'lactose-free milk: dairy only';
  assert (select food_groups from public.foods where source_key = 'T001') = '{meat,poultry}', 'chicken: meat + poultry';
  assert (select food_groups from public.foods where source_key = 'T006') = '{gluten}', 'oats: gluten';

  -- unknown tags are rejected by the trigger
  begin
    update public.foods set food_groups = '{not_a_tag}' where source_key = 'T001';
    assert false, 'unknown tag should have been rejected';
  exception when raise_exception then
    null;  -- expected
  end;

  -- match_ingredient ------------------------------------------------------------
  -- An alias wins outright
  insert into public.food_aliases (alias, food_id)
    select 'mince', food_id from public.foods where source_key = 'T007';
  select * into v from public.match_ingredient('Mince') where rank = 1;
  assert v.food_name = 'Beef, mince, regular fat, raw' and v.match_type = 'alias_exact' and v.score = 1 and v.is_confident, 'alias match';

  -- Aliases must be stored normalised
  begin
    insert into public.food_aliases (alias, food_id) select 'Rolled Oats', food_id from public.foods where source_key = 'T006';
    assert false, 'un-normalised alias should have been rejected';
  exception when check_violation then
    null;
  end;

  -- Asking for cooked skips the alias (aliases point at raw foods)
  select * into v from public.match_ingredient('fried mince') where rank = 1;
  assert v.match_type <> 'alias_fuzzy', 'cooked ingredient never fuzzy-matches an alias';

  -- Plain name: the raw entry beats the cooked one
  select * into v from public.match_ingredient('chicken breast') where rank = 1;
  assert v.food_name = 'Chicken, breast, lean flesh, raw', format('chicken breast -> %s', v.food_name);
  assert v.is_confident, 'chicken breast is confident';

  -- The main word counts: "milk" prefers a food that starts with Milk
  select * into v from public.match_ingredient('milk') where rank = 1;
  assert v.food_name like 'Milk,%', format('milk -> %s', v.food_name);

  -- Asking for cooked removes the raw bonus, so baked can win
  select * into v from public.match_ingredient('baked chicken breast') where rank = 1;
  assert v.food_name = 'Chicken, breast, lean flesh, baked', format('baked chicken breast -> %s', v.food_name);

  -- Plurals and quantities in the name still match
  select * into v from public.match_ingredient('2 chicken thighs') where rank = 1;
  assert v.food_name = 'Chicken, thigh, skinless, raw', format('2 chicken thighs -> %s', v.food_name);

  -- A typo still finds it
  select * into v from public.match_ingredient('chiken thigh') where rank = 1;
  assert v.food_name = 'Chicken, thigh, skinless, raw', format('chiken thigh -> %s', v.food_name);

  -- Nutrition and tags come back with the match
  select * into v from public.match_ingredient('rolled oats') where rank = 1;
  assert v.kcal_per_100g = 380.0 and v.food_groups = '{gluten}', 'rolled oats nutrition + tags';

  -- Nonsense finds nothing confident
  select count(*) into v_count from public.match_ingredient('xylophone') where is_confident;
  assert v_count = 0, 'nonsense is never confident';

  -- Only rank 1 can be confident, and the limit is respected
  select count(*) into v_count from public.match_ingredient('chicken', 2);
  assert v_count = 2, 'limit respected';
  select count(*) into v_count from public.match_ingredient('chicken') where is_confident and rank > 1;
  assert v_count = 0, 'only rank 1 is confident';

  -- Blank input returns nothing rather than everything
  select count(*) into v_count from public.match_ingredient('  ');
  assert v_count = 0, 'blank input';

  raise notice 'All nutrition tests passed';
end;
$$;

rollback;

-- Only reached if every check passed (a failed ASSERT stops the script)
select 'All nutrition tests passed' as result;
