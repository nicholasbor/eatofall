# Data model (draft)

Twelve Postgres tables. All user data is keyed by `user_id` (from Supabase Auth), so the schema moves unchanged to the self-built backend. The schema lives as SQL migration files in `supabase/migrations/`.

| Table | Key columns | Purpose |
| --- | --- | --- |
| `profiles` | user_id, sex, birth_date, height_cm, activity_level, goal_type, goal_weight_kg, goal_date, unit_system, meals_per_day, snacks_per_day, protein_g, fat_g, carbs_g | One row per user; macro columns null = default split |
| `user_preferences` | user_id, kind (cuisine_like, cuisine_dislike, exclude_food, exclude_group), value | Cuisines and exclusions |
| `weight_log` | user_id, logged_on, weight_kg | Weight history; latest row drives the target |
| `foods` | food_id, name, source, food_groups, kcal_per_100g, protein_g, carbs_g, fat_g | FSANZ + cached Open Food Facts items; food_groups tags such as lactose |
| `food_aliases` | alias, food_id | Common names mapped to foods |
| `unit_conversions` | food_id, unit, grams | "1 egg" → 50 g |
| `pantry_items` | user_id, food_id, added_on | Each user's own pantry |
| `recipes` | recipe_id, user_id, name, cuisine, servings, ingredients_json, steps_json, kcal_per_serving, protein_g, fat_g, carbs_g | Every generated recipe, so it can be reused |
| `saved_recipes` | user_id, recipe_id, liked, saved_on | Likes and saves; reused without an AI call |
| `meal_plans` | plan_id, user_id, plan_date, target_kcal, total_kcal | One row per planned day; also used for rate limits |
| `meal_plan_entries` | plan_id, slot, recipe_id, batch_id, servings, locked | What fills each meal or snack slot |
| `batch_cooks` | batch_id, user_id, recipe_id, cooked_on, portions, frozen | One batch-cooked recipe and its portions (V2) |

## Notes

- Enable row-level security on every user table (`user_id = auth.uid()`), even though the app only goes through endpoints.
- Enable `pg_trgm` for fuzzy ingredient matching on `foods.name` and `food_aliases.alias`.
- `goal_type`, `activity_level`, `unit_system` and `user_preferences.kind` should be Postgres enums or check constraints.
