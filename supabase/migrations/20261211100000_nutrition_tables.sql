-- M2 part 1: the nutrition tables.
--
-- foods             one row per food (FSANZ now, cached Open Food Facts later), values per 100 g
-- food_aliases      everyday names that point at one food ("mince" -> beef mince)
-- unit_conversions  grams in one unit of a food ("1 egg" -> 50 g)
--
-- These are shared reference data, not user data, so they have no user_id.
-- Row-level security is on with no policies: the app can't read them directly
-- (CLAUDE.md rule 3). Edge Functions read them with the service_role key, which
-- bypasses RLS and never leaves the backend.

-- Trigram fuzzy matching ("chiken brest" still finds "chicken breast").
-- Supabase keeps extensions in their own schema called extensions.
create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------------------
-- normalise_food_name: turns any food name into a plain search form.
--   'Chicken Thighs, skinless (Woolworths)' -> 'chicken thigh skinless'
-- Steps: lower case, punctuation to spaces, drop numbers, units, shop
-- brands and words that don't change the food (large, chopped, grated), then make each word singular. The singular rules are rough
-- ('cookies' -> 'cooky'), but the same rules run on both sides of every
-- comparison, so they only need to be consistent, not good English.
-- IMMUTABLE tells Postgres the same input always gives the same output, which
-- lets us use it in a generated column (like a deterministic function in Oracle).
-- ---------------------------------------------------------------------------
create or replace function public.normalise_food_name(p_name text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select nullif(btrim(regexp_replace(
    -- 5. singular: 's' at the end of a word, except after s, u or i (hummus, swiss)
    regexp_replace(
    -- 4. singular: 'es' after sh, ch, x, ss or o (peaches, tomatoes)
    regexp_replace(
    -- 3. singular: 'ies' -> 'y' (berries -> berry)
    regexp_replace(
    -- 2. drop numbers, units, shop brands and filler words
    regexp_replace(
    -- 1. lower case; anything that isn't a letter or digit becomes a space,
    --    and a number stuck to a unit is split ('500g' -> '500 g')
    regexp_replace(regexp_replace(lower(coalesce(p_name, '')), '[^a-z0-9]+', ' ', 'g'), '(\d)([a-z])', '\1 \2', 'g'),
      '\m(\d+|g|gm|gram|grams|kg|ml|l|litre|litres|cup|cups|tbsp|tsp|tablespoons?|teaspoons?|pinch|handful|woolworths|woolies|coles|aldi|iga|macro|homebrand|essentials|organic|brand|free range|large|medium|small|grated|sliced|chopped|shredded|finely|roughly|of|the|a|an)\M',
      ' ', 'g'),
      '\m(\w{2,})ies\M', '\1y', 'g'),
      '\m(\w+(sh|ch|x|ss|o))es\M', '\1', 'g'),
      '\m(\w{2,}[^siu\s])s\M', '\1', 'g'),
    '\s+', ' ', 'g')), '');
$$;

comment on function public.normalise_food_name(text) is
  'Plain search form of a food name: lower case, no punctuation, numbers, units or brands, singular words.';

-- ---------------------------------------------------------------------------
-- foods
-- ---------------------------------------------------------------------------
create table public.foods (
  food_id               bigint generated always as identity primary key,
  source                text not null check (source in ('fsanz', 'open_food_facts')),
  -- FSANZ "Public Food Key" (e.g. F002258) or an Open Food Facts barcode
  source_key            text not null,
  name                  text not null,
  -- Worked out from name, so it can never go stale
  search_name           text generated always as (public.normalise_food_name(name)) stored,
  -- FSANZ classification code; the first 2 digits are the major food group
  fsanz_classification  text,
  -- True for raw or uncooked entries, which the lookup prefers
  is_raw                boolean not null default false,
  -- Tags such as {dairy,lactose}; set by apply_food_group_rules(), see next migration
  food_groups           text[] not null default '{}',
  energy_kj_per_100g    numeric(6,1) not null check (energy_kj_per_100g >= 0),
  -- 1 kcal = 4.184 kJ. Stored, so queries and the app never redo the sum
  kcal_per_100g         numeric(6,1) generated always as (round(energy_kj_per_100g / 4.184, 1)) stored,
  protein_g_per_100g    numeric(5,2) not null check (protein_g_per_100g between 0 and 100),
  fat_g_per_100g        numeric(5,2) not null check (fat_g_per_100g between 0 and 100),
  -- "Available carbohydrate" (excludes fibre), which is what 4 kcal/g applies to
  carbs_g_per_100g      numeric(5,2) not null check (carbs_g_per_100g between 0 and 100),
  fibre_g_per_100g      numeric(5,2) check (fibre_g_per_100g between 0 and 100),
  -- Measured lactose; null = not measured. Drives the 'lactose' tag
  lactose_g_per_100g    numeric(5,2) check (lactose_g_per_100g between 0 and 100),
  imported_at           timestamptz not null default now(),
  unique (source, source_key)
);

comment on table public.foods is 'Nutrition per 100 g for each food. FSANZ AFCD data is credited in the app (docs/recipe-generation.md, Licences).';

-- GIN trigram indexes make fuzzy search fast (like a text index in Oracle).
create index foods_search_name_trgm on public.foods using gin (search_name extensions.gin_trgm_ops);
-- Lets "every food tagged lactose" be found without scanning the table
create index foods_food_groups_gin on public.foods using gin (food_groups);

-- ---------------------------------------------------------------------------
-- food_aliases
-- ---------------------------------------------------------------------------
create table public.food_aliases (
  -- Stored already normalised, so lookups compare like with like
  alias    text primary key check (alias = public.normalise_food_name(alias)),
  food_id  bigint not null references public.foods (food_id) on delete cascade
);

create index food_aliases_alias_trgm on public.food_aliases using gin (alias extensions.gin_trgm_ops);
create index food_aliases_food_id on public.food_aliases (food_id);

-- ---------------------------------------------------------------------------
-- unit_conversions
-- ---------------------------------------------------------------------------
create table public.unit_conversions (
  food_id  bigint not null references public.foods (food_id) on delete cascade,
  -- 'each' = one whole item (1 egg, 1 banana)
  unit     text not null check (unit in ('each', 'slice', 'cup', 'tbsp', 'tsp', 'clove', 'can', 'fillet', 'handful')),
  grams    numeric(6,1) not null check (grams > 0),
  primary key (food_id, unit)
);

-- ---------------------------------------------------------------------------
-- Lock the tables down: RLS on, no policies, so only the backend can read them.
-- ---------------------------------------------------------------------------
alter table public.foods            enable row level security;
alter table public.food_aliases     enable row level security;
alter table public.unit_conversions enable row level security;
