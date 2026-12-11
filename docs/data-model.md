# Data model (draft)

Sixteen Postgres tables. All user data is keyed by `user_id` (from Supabase Auth), so the schema moves unchanged to the self-built backend. The schema lives as SQL migration files in `supabase/migrations/`.

| Table | Key columns | Purpose |
| --- | --- | --- |
| `profiles` | user_id, sex, birth_date, height_cm, activity_level, goal_type, goal_weight_kg, goal_date, unit_system, meals_per_day, snacks_per_day, protein_g, fat_g, carbs_g | One row per user; macro columns null = default split |
| `user_preferences` | user_id, kind (cuisine_like, cuisine_dislike, exclude_food, exclude_group), value | Cuisines and exclusions |
| `weight_log` | user_id, logged_on, weight_kg | Weight history; latest row drives the target |
| `foods` | food_id, source, source_key, name, search_name, fsanz_classification, is_raw, food_groups, energy_kj_per_100g, kcal_per_100g, protein_g_per_100g, fat_g_per_100g, carbs_g_per_100g, fibre_g_per_100g, lactose_g_per_100g | FSANZ + cached Open Food Facts items, per 100 g; food_groups tags such as lactose (built in M2) |
| `food_aliases` | alias, food_id | Common names mapped to foods; alias stored normalised (M2) |
| `unit_conversions` | food_id, unit, grams | "1 egg" → 50 g (M2) |
| `food_group_tags` | tag, description | The allowed food group tags (M2) |
| `food_group_rules` | rule_id, tag, classification_pattern, name_pattern, exclude_name_pattern | Rules that tag foods; `refresh_food_tags()` applies them (M2) |
| `food_group_overrides` | source_key, tag, action, note | Adds or removes one tag on one food when the rules get it wrong (M2) |
| `pantry_items` | user_id, food_id, added_on | Each user's own pantry |
| `recipes` | recipe_id, user_id, name, cuisine, servings, ingredients_json, steps_json, prep_minutes, kcal_per_serving, protein_g, fat_g, carbs_g, source, model | Every generated recipe, so it can be reused; nutrition is per serving and calculated by our code (M3) |
| `saved_recipes` | user_id, recipe_id, liked, saved_on | Likes and saves; reused without an AI call |
| `meal_plans` | plan_id, user_id, generation_id, plan_date, target_kcal/protein/fat/carbs, total_kcal/protein/fat/carbs | One row per generated day; a date can have several, the newest is current (M3) |
| `meal_plan_entries` | plan_id, slot, position, recipe_id, batch_id, servings, locked | What fills each meal or snack slot; position numbers snacks (M3) |
| `meal_generations` | generation_id, user_id, started_at, finished_at, status, error, ai_calls | Every call to `/generate-meals`, good or failed; the daily limit counts it. Written only by SECURITY DEFINER functions (M3) |
| `batch_cooks` | batch_id, user_id, recipe_id, cooked_on, portions, frozen | One batch-cooked recipe and its portions (V2) |

## Notes

- Enable row-level security on every user table (`user_id = auth.uid()`), even though the app only goes through endpoints.
- `pg_trgm` (in the `extensions` schema) does fuzzy ingredient matching on `foods.search_name` and `food_aliases.alias`.
- Nutrition reference tables (`foods`, aliases, units, tags, rules) have RLS on with no policies: only the backend's service_role reads them. `match_ingredient(name, limit)` and `refresh_food_tags()` can only be run by service_role.
- `foods.search_name` and `foods.kcal_per_100g` are generated columns: `normalise_food_name(name)` and kJ ÷ 4.184.
- M3 functions: `match_ingredients(names[])` (service_role only) returns the best confident food per name in one call; `start_meal_generation(limit)` enforces 10 per rolling 24 hours (raises SQLSTATE `P0429`); `save_meal_plan(generation_id, plan_json)` saves recipes, plan and entries in one transaction as the signed-in user; `fail_meal_generation()` logs failures.
- `goal_type`, `activity_level`, `unit_system` and `user_preferences.kind` should be Postgres enums or check constraints.
