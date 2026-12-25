-- Tests for the common ingredients (planning a day without the pantry).
-- Safe to run against the real database: everything is rolled back at the end.
-- Success = a result row saying "All common ingredient tests passed".

begin;

do $$
declare
  v_count integer;
  v_names text;
begin
  select count(*) into v_count from public.common_ingredients();
  assert v_count > 200, format('expected over 200 common ingredients, got %s (run seed/common_ingredients.sql)', v_count);

  -- generate-meals accepts at most 400 (request.ts)
  assert v_count <= 400, format('%s common ingredients is more than generate-meals accepts', v_count);

  -- Basics are always added by generate-meals, so they must not be in the list too
  select string_agg(name, ', ') into v_names
    from public.common_ingredients() where name in ('water', 'salt', 'black pepper');
  assert v_names is null, format('basics should not be in the list: %s', v_names);

  -- Exclusions rely on the tags, so check the foods whose names hide what's in them
  select string_agg(w.name || ' needs ' || w.tag, ', ') into v_names
    from (values ('basil pesto', 'dairy'), ('basil pesto', 'tree_nut'),
                 ('green curry paste', 'fish'), ('green curry paste', 'shellfish'),
                 ('hoisin sauce', 'soy'), ('hoisin sauce', 'gluten'), ('hoisin sauce', 'sesame'),
                 ('soybean paste', 'soy'), ('soybean paste', 'gluten'), ('dark chocolate', 'soy'),
                 ('soy sauce', 'gluten'), ('oyster sauce', 'shellfish'), ('mayonnaise', 'egg'),
                 ('stock', 'meat'), ('puff pastry', 'dairy'), ('naan bread', 'dairy'),
                 ('mirin', 'alcohol'), ('hummus', 'sesame')) as w(name, tag)
    left join public.common_ingredients c on c.name = w.name
    left join public.foods f on f.food_id = c.food_id
   where not coalesce(w.tag = any (f.food_groups), false);
  assert v_names is null, format('missing food group tags: %s (run seed/food_group_rules.sql again)', v_names);
end $$;

-- The app must not be able to read the list directly (CLAUDE.md rule 3)
set local role authenticated;
do $$
begin
  perform public.common_ingredients();
  assert false, 'users must not be able to run common_ingredients directly';
exception when insufficient_privilege then null;
end $$;
do $$
begin
  perform 1 from public.common_ingredients;
  assert false, 'users must not be able to read the common_ingredients table';
exception when insufficient_privilege then null;
end $$;
reset role;

-- The backend can
set local role service_role;
do $$
begin
  assert (select count(*) from public.common_ingredients()) > 200, 'the backend should be able to read the list';
end $$;
reset role;

rollback;

select 'All common ingredient tests passed' as result;
