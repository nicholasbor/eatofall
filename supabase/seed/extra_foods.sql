-- Foods that FSANZ doesn't have, typed in by hand from another trusted
-- food composition table. Run after fsanz_foods.sql and food_aliases_and_units.sql.
-- Safe to run again: existing rows are updated, not duplicated.
--
-- Values are per 100 g of edible food, in the same form as FSANZ:
--   carbs = available carbohydrate (total carbohydrate minus fibre)
-- Food group tags aren't worked out for these (refresh_food_tags only reads
-- FSANZ classifications), so set food_groups here by hand when a food needs one.
--
-- Dragon fruit (pitaya), raw: USDA FoodData Central, FNDDS "Dragon fruit"
-- (public domain): 240 kJ, protein 0.36 g, fat 0.14 g, total carbohydrate
-- 15.2 g, fibre 3.1 g, so available carbohydrate = 15.2 - 3.1 = 12.1 g.

begin;

insert into public.foods
  (source, source_key, name, is_raw, food_groups,
   energy_kj_per_100g, protein_g_per_100g, fat_g_per_100g, carbs_g_per_100g, fibre_g_per_100g, lactose_g_per_100g)
values
  ('extra', 'X0001', 'Dragon fruit, peeled, raw', true, '{}', 240, 0.36, 0.14, 12.1, 3.1, 0)
on conflict (source, source_key) do update set
  name               = excluded.name,
  is_raw             = excluded.is_raw,
  food_groups        = excluded.food_groups,
  energy_kj_per_100g = excluded.energy_kj_per_100g,
  protein_g_per_100g = excluded.protein_g_per_100g,
  fat_g_per_100g     = excluded.fat_g_per_100g,
  carbs_g_per_100g   = excluded.carbs_g_per_100g,
  fibre_g_per_100g   = excluded.fibre_g_per_100g,
  lactose_g_per_100g = excluded.lactose_g_per_100g,
  imported_at        = now();

-- Everyday names, so "dragonfruit" and "pitaya" find it too
insert into public.food_aliases (alias, food_id)
select public.normalise_food_name(a.alias), f.food_id
  from (values ('X0001', 'dragon fruit'), ('X0001', 'dragonfruit'), ('X0001', 'pitaya'),
               ('X0001', 'red dragon fruit'), ('X0001', 'white dragon fruit')) a (source_key, alias)
  join public.foods f on f.source = 'extra' and f.source_key = a.source_key
on conflict (alias) do update set food_id = excluded.food_id;

-- One whole fruit is about 350 g, of which about 250 g is flesh
insert into public.unit_conversions (food_id, unit, grams)
select f.food_id, 'each', 250
  from public.foods f
 where f.source = 'extra' and f.source_key = 'X0001'
on conflict (food_id, unit) do update set grams = excluded.grams;

commit;

select 'Extra foods loaded: ' || count(*) as result from public.foods where source = 'extra';
