-- M2 part 3: the ingredient lookup.
--
-- match_ingredient('2 chicken thighs') returns the best few foods for a name,
-- best first, with a score from 0 to 1 and the nutrition needed to work out
-- calories. M3's Edge Function calls it for every ingredient the AI writes.
--
-- How a candidate is scored:
--   1.00  the normalised name exactly equals an alias or a food's search_name
--   else  a fuzzy score from trigram similarity (pg_trgm), blending
--         word_similarity (is the ingredient "inside" the food name?) with
--         similarity (how close are the two names overall? penalises extra words)
--   +0.15 when the food's main word (FSANZ names start with it, before the
--         first comma: "Milk, cow, fluid...") is in the ingredient name, so
--         "milk" prefers "Milk, cow..." over "Chocolate, milk"
--   +0.05 for raw/uncooked foods, unless the ingredient itself says cooked,
--         canned, roasted and so on (recipes weigh ingredients raw)
--   Fuzzy alias matches are skipped when the ingredient says cooked, since
--   aliases point at raw foods.
--   fuzzy scores are capped at 0.99, so an exact match always ranks first
-- Only the top result can be "confident" (score 0.8 or more). If it isn't, M3 flags the ingredient
-- to the user instead of guessing (docs/recipe-generation.md).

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
     where extensions.word_similarity(q.q, f.search_name) >= 0.3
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

comment on function public.match_ingredient(text, integer) is
  'Best matching foods for an ingredient name, best first. Only rank 1 can be confident; otherwise flag it to the user.';

-- Only the backend (service_role) may call it; the app goes through endpoints.
revoke execute on function public.match_ingredient(text, integer) from public, anon, authenticated;
