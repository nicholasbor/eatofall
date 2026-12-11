-- Fix for M2 and M3: explicit table privileges.
--
-- Newer Supabase projects no longer give the API roles (anon, authenticated,
-- service_role) automatic rights on new tables in the public schema. RLS
-- decides WHICH rows a role may see, but the role first needs the plain
-- GRANT on the table (like Oracle: object privileges first, then VPD policies).
--
-- Without this, saving a meal plan fails with "permission denied for table
-- meal_plans", and the Edge Function's food lookup fails on the food tables.
-- Every statement is safe to run again.

-- The backend (service_role) reads the nutrition reference tables.
grant select on public.foods, public.food_aliases, public.unit_conversions,
                public.food_group_tags, public.food_group_rules, public.food_group_overrides
  to service_role;
grant execute on function public.match_ingredient(text, integer) to service_role;
grant execute on function public.normalise_food_name(text) to service_role;

-- Signed-in users work with their own rows; the RLS policies limit them to those.
grant select, insert, update, delete on public.recipes, public.meal_plans, public.meal_plan_entries
  to authenticated;
-- The generation log is read-only for users; only the SECURITY DEFINER functions write it.
grant select on public.meal_generations to authenticated;
