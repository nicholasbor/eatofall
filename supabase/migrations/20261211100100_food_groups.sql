-- M2 part 2: food group tags (lactose, gluten, meat...) so group exclusions
-- can be enforced in code (CLAUDE.md rule 8).
--
-- Rather than tag 1,600 foods by hand, tags come from rules: "a food gets the
-- tag 'fish' if its FSANZ classification starts with 14, or its name matches
-- salmon|tuna|...". The rules live in a table, so fixing a wrong tag means
-- editing a rule and re-running refresh_food_tags(), not editing foods.

-- The allowed tags. foods.food_groups may only hold these (checked by trigger).
create table public.food_group_tags (
  tag          text primary key check (tag ~ '^[a-z_]+$'),
  description  text not null
);

insert into public.food_group_tags (tag, description) values
  ('dairy',     'Milk products from cows, goats or sheep, including lactose-free ones'),
  ('lactose',   'Contains lactose (0.5 g or more per 100 g, or dairy with no lactose figure); lactose-free products and aged hard cheeses are not tagged'),
  ('gluten',    'Wheat, barley, rye, oats, spelt, or foods made from them'),
  ('egg',       'Eggs or foods made with egg'),
  ('fish',      'Fin fish'),
  ('shellfish', 'Prawns, crab, lobster, mussels, oysters, squid and other seafood that is not fin fish'),
  ('peanut',    'Peanuts and peanut products'),
  ('tree_nut',  'Almonds, cashews, walnuts and other tree nuts'),
  ('soy',       'Soy beans and soy products such as tofu and soy milk'),
  ('sesame',    'Sesame seeds, tahini and sesame oil'),
  ('meat',      'Any meat or poultry'),
  ('red_meat',  'Beef, lamb, pork, veal, kangaroo, goat'),
  ('poultry',   'Chicken, turkey, duck'),
  ('pork',      'Pork, ham, bacon'),
  ('alcohol',   'Alcoholic drinks');

create table public.food_group_rules (
  rule_id                 bigint generated always as identity primary key,
  tag                     text not null references public.food_group_tags (tag),
  -- POSIX regular expressions, case-insensitive. Null means "any".
  classification_pattern  text,   -- matched against foods.fsanz_classification, e.g. '^19'
  name_pattern            text,   -- matched against foods.name
  exclude_name_pattern    text,   -- if the name matches this, the rule doesn't apply
  note                    text,
  check (classification_pattern is not null or name_pattern is not null)
);

-- Corrections for single foods that the rules get wrong, by FSANZ food key.
-- 'add' gives the food the tag; 'remove' takes it away. Applied last.
create table public.food_group_overrides (
  source_key  text not null,
  tag         text not null references public.food_group_tags (tag),
  action      text not null check (action in ('add', 'remove')),
  note        text not null,
  primary key (source_key, tag)
);

-- Keep foods.food_groups to known tags. A CHECK constraint can't look at
-- another table, so a trigger does it (same idea as an Oracle BEFORE trigger).
create or replace function public.check_food_groups()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_bad text;
begin
  select g into v_bad
    from unnest(new.food_groups) as g
   where not exists (select 1 from public.food_group_tags t where t.tag = g)
   limit 1;
  if v_bad is not null then
    raise exception 'Unknown food group tag "%" on food %', v_bad, new.name;
  end if;
  return new;
end;
$$;

create trigger foods_check_food_groups
  before insert or update of food_groups on public.foods
  for each row execute function public.check_food_groups();

-- Re-works out is_raw and food_groups for every FSANZ food. Run it after an
-- import or after changing a rule or override. Returns the number of foods changed.
--
-- The tags for a food are built in three steps:
--   1. every rule that matches the food adds its tag
--   2. lactose comes from the measured lactose figure when there is one:
--        0.5 g or more per 100 g  -> lactose
--        a figure under 0.5 g     -> no lactose tag (aged cheese, ghee), even if a rule said so
--        no figure                -> lactose if the food is dairy (rules decide)
--      and never for foods named "lactose free".
--      Lactose only comes from milk, so a food with lactose is also dairy
--   3. overrides add or remove single tags for single foods
create or replace function public.refresh_food_tags()
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_rows integer;
begin
  with rule_tags as (
    -- step 1: a row per (food, tag) for every rule that matches
    select f.food_id, r.tag
      from public.foods f
      join public.food_group_rules r
        on (r.classification_pattern is null or f.fsanz_classification ~ r.classification_pattern)
       and (r.name_pattern is null or f.name ~* r.name_pattern)
       and (r.exclude_name_pattern is null or f.name !~* r.exclude_name_pattern)
     where f.source = 'fsanz'
  ),
  step2 as (
    -- step 2: lactose from the measured figure
    select rt.food_id, rt.tag
      from rule_tags rt
      join public.foods f on f.food_id = rt.food_id
     where rt.tag <> 'lactose'
        or (f.lactose_g_per_100g is null and f.name !~* 'lactose[ -]free')
    union
    select f.food_id, 'lactose'
      from public.foods f
     where f.source = 'fsanz'
       and f.name !~* 'lactose[ -]free'
       and (f.lactose_g_per_100g >= 0.5
            or (f.lactose_g_per_100g is null
                and exists (select 1 from rule_tags rt where rt.food_id = f.food_id and rt.tag = 'dairy')))
  ),
  step2b as (
    select food_id, tag from step2
    union
    select food_id, 'dairy' from step2 where tag = 'lactose'
  ),
  step3 as (
    -- step 3: overrides
    select s.food_id, s.tag
      from step2b s
      join public.foods f on f.food_id = s.food_id
     where not exists (select 1 from public.food_group_overrides o
                        where o.source_key = f.source_key and o.tag = s.tag and o.action = 'remove')
    union
    select f.food_id, o.tag
      from public.food_group_overrides o
      join public.foods f on f.source = 'fsanz' and f.source_key = o.source_key
     where o.action = 'add'
  ),
  derived as (
    select f.food_id,
           f.name ~* '\m(raw|uncooked)\M' as is_raw,
           coalesce((select array_agg(distinct s.tag order by s.tag) from step3 s where s.food_id = f.food_id), '{}') as food_groups
      from public.foods f
     where f.source = 'fsanz'
  )
  update public.foods f
     set is_raw = d.is_raw,
         food_groups = d.food_groups
    from derived d
   where d.food_id = f.food_id
     and (f.is_raw, f.food_groups) is distinct from (d.is_raw, d.food_groups);

  get diagnostics v_rows = row_count;
  return v_rows;
end;
$$;

alter table public.food_group_tags  enable row level security;
alter table public.food_group_rules enable row level security;
alter table public.food_group_overrides enable row level security;

-- Only the backend (service_role) may run these.
revoke execute on function public.refresh_food_tags() from public, anon, authenticated;
