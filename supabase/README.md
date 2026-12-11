# Supabase database

Everything in the database is created from files in this folder (CLAUDE.md rule 5).

| Folder | What's in it | When it runs |
| --- | --- | --- |
| `migrations/` | Tables, indexes and functions. Named `YYYYMMDDHHMMSS_name.sql` so they sort in the order they must run | Once each, in order |
| `seed/` | Reference data: FSANZ foods, food group rules, aliases, unit conversions. Every file is safe to run again | After the migrations, and again whenever a file changes |
| `tests/` | SQL tests. They change nothing (the function tests roll back) | Any time |

## Setting up the database (Supabase SQL editor)

Open the project at https://supabase.com/dashboard/project/ymlzgxjfiehgpqotjloh, then **SQL Editor → New query**. For each file below, open it in VS Code, copy all of it, paste it into the editor and press **Run**. Each one should finish with "Success".

1. `migrations/20261211100000_nutrition_tables.sql`
2. `migrations/20261211100100_food_groups.sql`
3. `migrations/20261211100200_match_ingredient.sql`
4. `seed/food_group_rules.sql`
5. `seed/fsanz_foods.sql` (large: about 1,600 foods)
6. `seed/food_aliases_and_units.sql`
7. `tests/nutrition_tests.sql`: the Results panel should say **All nutrition tests passed**
8. `tests/nutrition_data_checks.sql`: should say **All data checks passed**

Then try the lookup:

```sql
select rank, food_name, match_type, score, is_confident, kcal_per_100g, food_groups
from match_ingredient('2 chicken thighs');
```

## Re-importing FSANZ data

Only needed when FSANZ publishes a new release.

```bash
cd scripts/import-fsanz
npm install
npm test
npm run build-sql -- "/path/to/AFCD Release 3 - Nutrient profiles.xlsx"
```

That rewrites `seed/fsanz_foods.sql`. Run it again in the SQL editor: existing foods are updated, new ones added. Then run the two test files.

## Changing food group tags

Edit `seed/food_group_rules.sql` (a rule, or an override for one food), run it in the SQL editor, then run `tests/nutrition_data_checks.sql`. To see what a tag covers:

```sql
select name from foods where 'lactose' = any(food_groups) order by name;
```
