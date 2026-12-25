# Data model (draft)

Eighteen Postgres tables. All user data is keyed by `user_id` (from Supabase Auth), so the schema moves unchanged to the self-built backend. The schema lives as SQL migration files in `supabase/migrations/`.

| Table | Key columns | Purpose |
| --- | --- | --- |
| `profiles` | user_id, sex, birth_date, height_cm, activity_level, goal_type, goal_weight_kg, goal_date, unit_system, meals_per_day, snacks_per_day, protein_g, fat_g, carbs_g | One row per user; macro columns null = default split (M4) |
| `user_preferences` | user_id, kind (cuisine_like, cuisine_dislike, exclude_food, exclude_group), value | Cuisines and exclusions (M4) |
| `weight_log` | user_id, logged_on, weight_kg | Weight history; latest row drives the target, and its date is where the deficit is counted from (M4) |
| `foods` | food_id, source, source_key, name, search_name, fsanz_classification, is_raw, food_groups, energy_kj_per_100g, kcal_per_100g, protein_g_per_100g, fat_g_per_100g, carbs_g_per_100g, fibre_g_per_100g, lactose_g_per_100g, ingredients_text, popularity | FSANZ foods + packaged products from Open Food Facts (`source_key` = barcode), per 100 g; ingredients_text and popularity are for packaged products only; food_groups tags such as lactose (built in M2) |
| `food_aliases` | alias, food_id | Common names mapped to foods; alias stored normalised (M2) |
| `unit_conversions` | food_id, unit, grams | "1 egg" → 50 g (M2) |
| `common_ingredients` | name, food_id | About 230 everyday supermarket foods the AI may use when a day is planned without the pantry; read through `common_ingredients()`, service_role only |
| `food_group_tags` | tag, description | The allowed food group tags (M2) |
| `food_group_rules` | rule_id, tag, classification_pattern, name_pattern, exclude_name_pattern | Rules that tag foods; `refresh_food_tags()` applies them (M2) |
| `food_group_overrides` | source_key, tag, action, note | Adds or removes one tag on one food when the rules get it wrong (M2) |
| `pantry_items` | pantry_item_id, user_id, food_id, name, added_on | Each user's own pantry; `name` is what recipes call the food (M4) |
| `recipes` | recipe_id, user_id, name, cuisine, servings, ingredients_json, steps_json, prep_minutes, kcal_per_serving, protein_g, fat_g, carbs_g, source, model, origin_recipe_id | Every generated recipe, so it can be reused; nutrition is per serving and calculated by our code (M3) |
| `saved_recipes` | user_id, recipe_id, liked, saved, saved_on | Likes and saves; reused without an AI call (M4) |
| `meal_plans` | plan_id, user_id, generation_id, plan_date, target_kcal/protein/fat/carbs, total_kcal/protein/fat/carbs | One row per generated day; a date can have several, the newest is current (M3) |
| `meal_plan_entries` | plan_id, slot, position, recipe_id, batch_id, servings, locked | What fills each meal or snack slot; position numbers snacks (M3) |
| `meal_generations` | generation_id, user_id, started_at, finished_at, status, error, ai_calls | Every call to `/generate-meals`, good or failed; the daily limit counts it. Written only by SECURITY DEFINER functions (M3) |
| `batch_cooks` | batch_id, user_id, recipe_id, cooked_on | One recipe cooked once for several meals (V2) |
| `batch_portions` | batch_id, user_id, eat_on, slot, position | The day and meal each portion is for; one portion per slot (V2) |

## Notes

- Enable row-level security on every user table (`user_id = auth.uid()`), even though the app only goes through endpoints.
- `pg_trgm` (in the `extensions` schema) does fuzzy ingredient matching on `foods.search_name` and `food_aliases.alias`.
- Nutrition reference tables (`foods`, aliases, units, tags, rules) have RLS on with no policies: only the backend's service_role reads them. `match_ingredient(name, limit)` and `refresh_food_tags()` can only be run by service_role.
- `foods.search_name` and `foods.kcal_per_100g` are generated columns: `normalise_food_name(name)` and kJ ÷ 4.184.
- M3 functions: `match_ingredients(names[])` (service_role only) returns the best confident food per name in one call; `start_meal_generation(limit)` enforces 10 per rolling 24 hours (raises SQLSTATE `P0429`); `save_meal_plan(generation_id, plan_json)` saves recipes, plan and entries in one transaction as the signed-in user (a meal with a `recipe_id` points at a recipe the user already has, for a swap); `fail_meal_generation()` logs failures.
- M4 functions (`20261222090000_app_data.sql`), each returning JSON for the app: `get_account()`, `save_profile()`, `save_settings()`, `save_preferences()`, `get_pantry()`, `add_pantry_item()`, `remove_pantry_item()`, `get_meal_plan(date)`, `get_recipe(id)`, `get_saved_recipes()`, `mark_recipe(id, liked, saved)`, `reusable_recipes(date)`; `get_weight_log()` and `log_weight(weight_kg, today)` (`20261225110000_weight_log.sql`): one weigh-in a day, always saved; `recent_meal_names(date)` (`20261225090000_recent_meal_names.sql`): names of the meals planned that day or the 2 days before; `get_batches(from)`, `create_batch(recipe_id, cooked_on, portions)`, `delete_batch(id)` and `batch_portions_on(date)` (`20261225120000_batch_cooking.sql`); and for service_role only, `search_foods(query)` and `foods_by_id(ids)`.
- `recipes.origin_recipe_id` is set on a reused copy of a saved recipe (its amounts are rescaled for the new day) and points at the original, which holds the like and save.
