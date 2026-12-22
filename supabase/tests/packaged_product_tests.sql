-- Tests for packaged products (migration 20261222130000), using made-up ones.
-- Run after seed/fsanz_foods.sql and seed/food_aliases_and_units.sql. Safe to
-- run against the real database: everything is rolled back at the end.
-- Success = a result row saying "All packaged product tests passed".

begin;

insert into public.foods
  (source, source_key, name, energy_kj_per_100g, protein_g_per_100g, fat_g_per_100g, carbs_g_per_100g, food_groups, ingredients_text, popularity)
values
  ('open_food_facts', '0000000000017', 'Greek Yoghurt (Testbrand)',   390, 9.4, 4.5, 3.8, '{dairy,lactose}', 'milk, live cultures', 5),
  ('open_food_facts', '0000000000024', 'Vanilla Yogurt (Testbrand)',  400, 5, 3, 12, '{dairy,lactose}', null, 50),
  -- the same product listed twice; the one with an ingredient list is better
  ('open_food_facts', '0000000000031', 'Vanilla yogurt (Testbrand)',  400, 5, 3, 12, '{dairy,lactose}', 'milk, sugar, vanilla', 2),
  ('open_food_facts', '0000000000048', 'Salt',                       2000, 20, 40, 5, '{peanut}', 'peanuts, salt', 9);

do $$
declare
  v record;
  v_names text[];
begin
  -- Name guessing never lands on a packaged product, even with the exact name
  select * into v from public.match_ingredient('salt', 1);
  assert v.food_name <> 'Salt' and v.is_confident, format('salt matched %s', v.food_name);
  select * into v from public.match_ingredient('greek yoghurt testbrand', 1);
  assert v.food_name not like '%Testbrand%', 'match_ingredient must skip packaged products';

  -- A brand finds its products: most scanned first, one row per name, either spelling
  select array_agg(name order by ord) into v_names
    from public.search_foods('testbrand', 8) with ordinality as s (food_id, name, food_name, packaged, kcal, ord)
   where packaged;
  assert v_names = array['Greek Yoghurt (Testbrand)', 'Vanilla yogurt (Testbrand)'], format('brand search gave %s', v_names);
  select array_agg(name) into v_names from public.search_foods('testbrand vanilla yoghurt', 8) where packaged;
  assert v_names = array['Vanilla yogurt (Testbrand)'], format('words in any order gave %s', v_names);

  -- Plain foods still come first, and the calories come back
  select * into v from public.search_foods('yoghurt', 8) limit 1;
  assert not v.packaged, 'plain yoghurt should come before packaged';
  select * into v from public.search_foods('greek yoghurt testbrand', 8) where packaged limit 1;
  assert v.kcal_per_100g = 93.2, format('kcal should come back, got %s', v.kcal_per_100g);

  -- Barcodes
  select * into v from public.food_by_barcode('0000000000017');
  assert v.name = 'Greek Yoghurt (Testbrand)' and v.packaged, 'barcode lookup';
  assert not exists (select 1 from public.food_by_barcode('0000000000000')), 'unknown barcode gives no rows';

  -- What generate-meals needs to check exclusions
  select * into v from public.foods_by_id(array(select food_id from public.foods where source_key = '0000000000024'));
  assert v.packaged and v.ingredients_text is null, 'foods_by_id should say the ingredient list is missing';
end $$;

set local role authenticated;
do $$
begin
  perform public.food_by_barcode('0000000000017');
  assert false, 'users must not be able to run food_by_barcode directly';
exception when insufficient_privilege then null;
end $$;
reset role;

select 'All packaged product tests passed' as result;

rollback;
