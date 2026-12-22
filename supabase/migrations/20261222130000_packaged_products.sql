-- Packaged supermarket products from Open Food Facts.
--
-- They live in public.foods next to the FSANZ foods (source =
-- 'open_food_facts', source_key = the barcode), so the pantry, recipes and
-- calorie sums work the same for both. The rows themselves are loaded from
-- seed/packaged_products/ (made by scripts/import-off).
--
-- Two differences from FSANZ foods:
--   * They are only ever picked by the user, by name or barcode. The
--     name-guessing lookup (match_ingredient) skips them, so "salt" can't turn
--     into a packet of salted nuts.
--   * Their food group tags are worked out by the import from the label, not by
--     refresh_food_tags(). Without an ingredient list we can't know what is in
--     a product, so generate-meals leaves it out for anyone with exclusions.

alter table public.foods
  add column ingredients_text text,
  add column popularity integer not null default 0 check (popularity >= 0);

comment on column public.foods.ingredients_text is
  'Packaged products: the ingredient list in lower case. Null = we have no list we can read, so exclusions cannot be checked.';
comment on column public.foods.popularity is
  'Packaged products: how often people scan it (Open Food Facts), to put common products first. 0 for products mainly sold overseas.';

-- Full-text index for the product search: every word typed must start a word in
-- the name, in any order (like an Oracle Text CONTEXT index). Much faster than
-- comparing 66,000 names one by one on each key press.
create or replace function public.product_search_vector(p_search_name text)
returns tsvector
language sql
immutable
parallel safe
set search_path = ''
as $$
  -- Labels spell it yoghurt, yogurt and yoghourt
  select to_tsvector('pg_catalog.simple', regexp_replace(coalesce(p_search_name, ''), 'yogho?urt', 'yogurt', 'g'));
$$;

create index foods_product_search on public.foods using gin (public.product_search_vector(search_name))
  where source = 'open_food_facts';

-- ---------------------------------------------------------------------------
-- match_ingredient: the same as before, but without packaged products
-- ---------------------------------------------------------------------------
create or replace function public.match_ingredient(p_name text, p_limit integer default 5)
returns table (
  rank                integer,
  food_id             bigint,
  food_name           text,
  match_type          text,     -- alias_exact, name_exact, alias_fuzzy, name_fuzzy
  score               numeric,
  is_confident        boolean,
  kcal_per_100g       numeric,
  protein_g_per_100g  numeric,
  fat_g_per_100g      numeric,
  carbs_g_per_100g    numeric,
  food_groups         text[]
)
language sql
stable
set search_path = ''
as $$
  with q as (
    select public.normalise_food_name(p_name) as q,
           coalesce(p_name, '') ~* '\m(cook|cooked|boiled|baked|roast|roasted|fried|grilled|steamed|poached|toasted|canned|tinned|dried)\M' as wants_cooked
  ),
  candidates as (
    select a.food_id, 'alias_exact' as match_type, 1.0::numeric as base
      from public.food_aliases a join q on a.alias = q.q
    union all
    select f.food_id, 'name_exact', 1.0
      from public.foods f join q on f.search_name = q.q
     where f.source <> 'open_food_facts'
    union all
    select a.food_id, 'alias_fuzzy',
           (0.6 * extensions.word_similarity(q.q, a.alias) + 0.4 * extensions.similarity(q.q, a.alias))::numeric
      from public.food_aliases a cross join q
     where extensions.word_similarity(q.q, a.alias) >= 0.3
       -- aliases point at raw foods, so "baked chicken breast" must not
       -- fuzzy-match the alias "chicken breast"
       and not q.wants_cooked
    union all
    select f.food_id, 'name_fuzzy',
           (0.6 * extensions.word_similarity(q.q, f.search_name) + 0.4 * extensions.similarity(q.q, f.search_name))::numeric
      from public.foods f cross join q
     where f.source <> 'open_food_facts'
       and extensions.word_similarity(q.q, f.search_name) >= 0.3
  ),
  scored as (
    -- best way each food was found (an exact alias beats a fuzzy name match)
    select distinct on (c.food_id)
           c.food_id, c.match_type,
           case when c.base >= 1.0 then 1.0
                else least(0.99,
                       c.base
                       + case when ' ' || q.q || ' ' like '% ' || public.normalise_food_name(split_part(f.name, ',', 1)) || ' %'
                              then 0.15 else 0 end
                       + case when f.is_raw and not q.wants_cooked then 0.05 else 0 end)
           end as score,
           f.name, f.is_raw
      from candidates c
      join public.foods f on f.food_id = c.food_id
     cross join q
     order by c.food_id, c.base desc, c.match_type
  ),
  ranked as (
    select s.*,
           row_number() over (order by s.score desc, s.is_raw desc, length(s.name), s.food_id)::integer as rnk
      from scored s
  )
  select r.rnk,
         r.food_id,
         r.name,
         r.match_type,
         round(r.score, 3),
         r.rnk = 1 and r.score >= 0.8,
         f.kcal_per_100g,
         f.protein_g_per_100g,
         f.fat_g_per_100g,
         f.carbs_g_per_100g,
         f.food_groups
    from ranked r
    join public.foods f on f.food_id = r.food_id
   where r.rnk <= greatest(coalesce(p_limit, 5), 1)
   order by r.rnk;
$$;

-- ---------------------------------------------------------------------------
-- Food search. The columns a function returns can't be changed in place, so
-- drop it and make it again (and grant it again at the end).
-- ---------------------------------------------------------------------------
drop function public.search_foods(text, integer);

/* Best foods for what's typed so far, best first. Everyday names (aliases)
   come before full FSANZ names, and "starts with" before "contains"; the
   fuzzy match at the end forgives typos ("brocoli"). One row per food.
   Aliases are stored in the singular ("rolled oat"), so when the user has typed
   a whole alias the name comes back as they typed it ("rolled oats").

   The first 4 plain foods come first, then the 4 most scanned packaged
   products, then the rest. A brand ("chobani") has no plain foods, so its
   products come first. */
create function public.search_foods(p_query text, p_limit integer default 8)
returns table (food_id bigint, name text, food_name text, packaged boolean, kcal_per_100g numeric)
language sql
stable
set search_path = ''
as $$
  with q as (
    -- escape % and _ so they aren't treated as LIKE wildcards
    select n.q, replace(replace(replace(n.q, '\', '\\'), '%', '\%'), '_', '\_') as like_q
      from (select public.normalise_food_name(p_query) as q) n
     where length(n.q) >= 2
  ),
  hits as (
    select a.food_id,
           case when a.alias = q.q then lower(trim(p_query)) else a.alias end as name,
           case when a.alias = q.q then 0
                when a.alias like q.like_q || '%' then 1
                when a.alias like '% ' || q.like_q || '%' then 3
                else 5 end as grp,
           extensions.word_similarity(q.q, a.alias) as sim
      from public.food_aliases a cross join q
     where a.alias like q.like_q || '%'
        or a.alias like '% ' || q.like_q || '%'
        or extensions.word_similarity(q.q, a.alias) >= 0.5
    union all
    select f.food_id, f.name,
           case when f.search_name = q.q then 0
                when f.search_name like q.like_q || '%' then 2
                when f.search_name like '% ' || q.like_q || '%' then 4
                else 6 end,
           extensions.word_similarity(q.q, f.search_name)
      from public.foods f cross join q
     where f.source <> 'open_food_facts'
       and (f.search_name like q.like_q || '%'
        or f.search_name like '% ' || q.like_q || '%'
        or extensions.word_similarity(q.q, f.search_name) >= 0.5)
  ),
  best as (
    -- distinct on = keep the first row per food (like row_number() = 1 in Oracle)
    select distinct on (h.food_id) h.*
      from hits h
     order by h.food_id, h.grp, h.sim desc, length(h.name), h.name
  ),
  plain as (
    select b.food_id, left(b.name, 100) as name, b.grp, b.sim,
           row_number() over (order by b.grp, b.sim desc, f.is_raw desc, length(b.name), b.name) as rn
      from best b
      join public.foods f on f.food_id = b.food_id
  ),
  words as (
    -- 'greek yoghurt' -> 'greek:* & yogurt:*' (normalised text is only a-z, 0-9 and spaces)
    select string_agg(w || ':*', ' & ')::tsquery as tsq
      from q cross join regexp_split_to_table(regexp_replace(q.q, 'yogho?urt', 'yogurt', 'g'), ' ') as w
  ),
  matching_products as (
    -- The same product is often listed several times: keep the best entry per name
    select distinct on (lower(f.name))
           f.food_id, f.name, f.popularity, f.ingredients_text is not null as has_list
      from public.foods f cross join words
     where f.source = 'open_food_facts'
       and public.product_search_vector(f.search_name) @@ words.tsq
     order by lower(f.name), f.ingredients_text is null, f.popularity desc, f.food_id
  ),
  products as (
    select p.food_id, p.name,
           row_number() over (order by p.popularity desc, p.has_list desc, length(p.name), p.food_id) as rn
      from matching_products p
  ),
  merged as (
    select p.food_id, p.name, p.rn,
           case when p.grp <= 4 and p.rn <= 4 then 1
                -- a close typo match ("brocoli") is a plain food too
                when p.sim >= 0.6 and p.rn <= 2 then 1
                when p.grp <= 4 then 3
                else 5 end as tier
      from plain p
    union all
    select p.food_id, p.name, p.rn, case when p.rn <= 4 then 2 else 4 end
      from products p
  )
  select m.food_id, m.name, f.name, f.source = 'open_food_facts', f.kcal_per_100g
    from merged m
    join public.foods f on f.food_id = m.food_id
   order by m.tier, m.rn
   limit least(greatest(coalesce(p_limit, 8), 1), 25);
$$;

/* The product with this barcode, in the same shape as search_foods. */
create function public.food_by_barcode(p_barcode text)
returns table (food_id bigint, name text, food_name text, packaged boolean, kcal_per_100g numeric)
language sql
stable
set search_path = ''
as $$
  select f.food_id, left(f.name, 100), f.name, true, f.kcal_per_100g
    from public.foods f
   where f.source = 'open_food_facts' and f.source_key = p_barcode;
$$;

-- ---------------------------------------------------------------------------
-- foods_by_id: also says whether a food is packaged, and what's in it
-- ---------------------------------------------------------------------------
drop function public.foods_by_id(bigint[]);

/* Nutrition for known foods, in the same shape as match_ingredients(), plus
   what generate-meals needs to check exclusions on a packaged product. */
create function public.foods_by_id(p_food_ids bigint[])
returns table (
  food_id             bigint,
  food_name           text,
  kcal_per_100g       numeric,
  protein_g_per_100g  numeric,
  fat_g_per_100g      numeric,
  carbs_g_per_100g    numeric,
  food_groups         text[],
  each_g              numeric,
  packaged            boolean,
  ingredients_text    text
)
language sql
stable
set search_path = ''
as $$
  select f.food_id, f.name, f.kcal_per_100g, f.protein_g_per_100g, f.fat_g_per_100g,
         f.carbs_g_per_100g, f.food_groups, u.grams, f.source = 'open_food_facts', f.ingredients_text
    from public.foods f
    left join public.unit_conversions u on u.food_id = f.food_id and u.unit = 'each'
   where f.food_id = any (p_food_ids);
$$;

-- Backend only, as before (Postgres lets everyone run a new function by default)
revoke execute on function
  public.product_search_vector(text), public.search_foods(text, integer), public.food_by_barcode(text), public.foods_by_id(bigint[])
from public, anon, authenticated;
grant execute on function
  public.product_search_vector(text), public.search_foods(text, integer), public.food_by_barcode(text), public.foods_by_id(bigint[])
to service_role;
