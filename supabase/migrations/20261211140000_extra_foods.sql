-- Lets the foods table hold foods that FSANZ doesn't have (dragon fruit, say).
-- They come from another trusted food composition table, are typed in by hand
-- in seed/extra_foods.sql, and use source = 'extra'.
--
-- A CHECK constraint can't be edited in place (same as Oracle), so it is
-- dropped and added again with the new value. Postgres named the original
-- one foods_source_check.

alter table public.foods drop constraint foods_source_check;
alter table public.foods add constraint foods_source_check
  check (source in ('fsanz', 'open_food_facts', 'extra'));

comment on column public.foods.source is
  'fsanz = AFCD import; open_food_facts = cached product; extra = hand-entered from another food composition table (seed/extra_foods.sql)';
