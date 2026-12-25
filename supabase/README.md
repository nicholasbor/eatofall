# Supabase database

Everything in the database is created from files in this folder (CLAUDE.md rule 5).

| Folder | What's in it | When it runs |
| --- | --- | --- |
| `migrations/` | Tables, indexes and functions. Named `YYYYMMDDHHMMSS_name.sql` so they sort in the order they must run | Once each, in order |
| `seed/` | Reference data: FSANZ foods, food group rules, aliases, unit conversions. Every file is safe to run again | After the migrations, and again whenever a file changes |
| `tests/` | SQL tests. They change nothing (the function tests roll back) | Any time |
| `functions/` | Edge Functions (TypeScript on Deno): `generate-meals` (M3), `app-api` (M4), and `_shared` code both use | Deployed with the Supabase CLI |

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

## M3: meal generation

### 1. Database

In the SQL editor, run these files the same way as above:

1. `migrations/20261211120000_meal_generation.sql`
2. `migrations/20261211130000_table_grants.sql` (table rights for the API roles; newer Supabase projects don't grant them automatically)
3. `migrations/20261211140000_extra_foods.sql` (lets the foods table hold foods FSANZ doesn't have)
4. `seed/extra_foods.sql`: should say **Extra foods loaded: 1** (dragon fruit)
5. `tests/meal_generation_tests.sql`: should say **All meal generation tests passed**

### 2. Claude API key and spending cap

1. Sign in at https://platform.claude.com (the Claude Console; a separate account from claude.ai) and add a few dollars of credit under **Billing**.
2. **Settings → Limits**: set a low monthly spend limit (e.g. US$5). Two users cost about US$0.20 a month.
3. **API keys → Create key**, name it `eatofall-supabase`, and copy it.
4. In Supabase: **Edge Functions → Secrets → Add new secret**: name `ANTHROPIC_API_KEY`, value the key. Save. The key never goes in the repo or the app (CLAUDE.md rule 4).

### 3. Deploy the function (Mac Terminal or Windows PowerShell, from the repo root)

```bash
npx supabase@3 login
npx supabase@3 functions deploy generate-meals --remote=ymlzgxjfiehgpqotjloh --use-api
```

`login` opens the browser once. `--use-api` bundles the function on Supabase's servers, so Docker isn't needed. Deploy again after any change to `functions/generate-meals/`.

### 4. Try it

1. **Authentication → Users → Add user → Create new user**: an email (it doesn't have to be real) and a password, with **Auto Confirm User** ticked.
2. From the repo root: `node scripts/try-generate-meals/try.mjs`, then type that email and password.

It prints a day of meals with the nutrition our code worked out. Since M4 it uses the profile, preferences and pantry that user has saved, so fill those in with the app first. Each try uses one of the user's 10 generations per 24 hours.

To see what was saved:

```sql
select * from meal_generations order by started_at desc;   -- every attempt, with errors
select * from meal_plans order by created_at desc;
select r.name, r.kcal_per_serving, r.ingredients_json from recipes r order by r.created_at desc;
```

Function logs (errors, timings): **Edge Functions → generate-meals → Logs**.

## M4: the app's data and endpoints

Do these in order, because the functions need the new tables.

1. **Database.** In the SQL editor, run `migrations/20261222090000_app_data.sql` and `migrations/20261222113000_recipe_delete_cascade.sql` (lets a user be deleted), then `tests/app_data_tests.sql`: it should say **All app data tests passed**. (The M3 files above must be in first, including `20261211140000_extra_foods.sql` and `seed/extra_foods.sql`.)
2. **Deploy both functions**, from the repo root:

   ```bash
   npx supabase@3 functions deploy generate-meals app-api --remote=ymlzgxjfiehgpqotjloh --use-api
   ```

3. **Turn off public sign-ups.** In the dashboard, open **Authentication → Sign In / Providers** and turn off **Allow new users to sign up**. The app has no sign-up screen, but without this anyone with the app's public key could make an account and spend the AI budget.
4. **Make an account for each person:** **Authentication → Users → Add user → Create new user**, with **Auto Confirm User** ticked.

From M4, `generate-meals` needs only `{ "plan_date": "YYYY-MM-DD" }` and reads the rest from the database. Two optional fields say how to plan the day (`docs/recipe-generation.md`, "Request").

## Packaged products

About 65,000 supermarket products from Open Food Facts. Do these in this order: the new functions block products that clash with someone's exclusions, so they must be live before the products are.

1. **Database.** In the SQL editor, run `migrations/20261222130000_packaged_products.sql`.
2. **Deploy both functions**, from the repo root:

   ```bash
   npx supabase@3 functions deploy generate-meals app-api --remote=ymlzgxjfiehgpqotjloh --use-api
   ```

3. **Load the products** (13 files, about 10 MB; sent by the Supabase CLI because they are too big to paste):

   ```bash
   npx supabase@3 login
   cd scripts/import-off
   npm run load
   ```

4. **Check.** Run `tests/packaged_product_tests.sql`: it should say **All packaged product tests passed**. Then `select count(*) from foods where source = 'open_food_facts';` should give 64830.

**Refreshing them** (every few months, or when new products are missing): in `scripts/import-off`, run `npm run build-sql` (downloads 1.5 GB, takes a few minutes), then `npm run load`. Existing products are updated and new ones added.

## Planning without the pantry

"Any ingredients" on the Today screen. Do these in order, before using the new version of the app.

1. **Database.** In the SQL editor, run `migrations/20261223100000_common_ingredients.sql`, then `seed/food_group_rules.sql` (again: it has new tags for pesto, hoisin and a few other sauces), then `seed/common_ingredients.sql`: it should say **Common ingredients loaded: 233**. Then run `tests/common_ingredients_tests.sql`: it should say **All common ingredient tests passed**.
2. **Deploy the function**, from the repo root:

   ```bash
   npx supabase@3 functions deploy generate-meals --remote=ymlzgxjfiehgpqotjloh --use-api
   ```

To change the list, edit `seed/common_ingredients.sql` and run it again. No deploy needed.

## Avoiding recent meals

"Plan different meals" tells the AI what was planned lately. In the SQL editor, run `migrations/20261225090000_recent_meal_names.sql` **before** deploying `generate-meals` again: the new version calls it.

## Swapping one meal

In the SQL editor, run `migrations/20261225100000_swap_meal.sql`, then deploy `generate-meals`. `tests/app_data_tests.sql` covers it.

## Weight log

In the SQL editor, run `migrations/20261225110000_weight_log.sql`, then deploy `app-api`. `tests/app_data_tests.sql` covers it.

## Batch cooking

In the SQL editor, run `migrations/20261225120000_batch_cooking.sql` (after `20261225100000_swap_meal.sql`), then `tests/batch_cooking_tests.sql`: it should say **All batch cooking tests passed**. Then deploy both functions.

## Tests on GitHub

Every pull request runs the app, backend and SQL tests (`.github/workflows/tests.yml`). The SQL part is `tests/run.sh`: it builds a new database from the migrations and seed files, runs every file in `tests/`, and removes it again. It needs a Postgres on the same computer and refuses to run against any other. A new migration or test file is picked up by itself; add a new seed file to the list in `run.sh`.

`tests/local_supabase.sql` stands in for the parts of Supabase a plain Postgres doesn't have. Never run it in the Supabase SQL editor.

### The shared calculator

The calorie calculator in `app/src/logic` is copied to `functions/_shared/logic`, so the backend blocks unsafe targets with exactly the same code. After changing `energy.ts`, `macros.ts`, `profile.ts`, `target.ts` or `units.ts`, run `node scripts/sync-shared-logic/sync.mjs` and deploy again. A unit test in the app fails if the copies differ.

### Running the function's unit tests

Run them in each function's folder (`generate-meals` and `app-api`). They need [Deno](https://docs.deno.com/runtime/getting_started/installation/) (Mac: `brew install deno`; Windows: `winget install DenoLand.Deno`). No database or API key needed: the AI and the food lookup are faked.

```bash
cd supabase/functions/generate-meals
deno test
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

## Adding a food FSANZ doesn't have

Add a row to `seed/extra_foods.sql` with the next `X000n` key, values per 100 g from a trusted food composition table (write the source in a comment, and use available carbohydrate: total minus fibre), plus its everyday names as aliases. Then run the file again in the SQL editor.

## Changing food group tags

Edit `seed/food_group_rules.sql` (a rule, or an override for one food), run it in the SQL editor, then run `tests/nutrition_data_checks.sql`. To see what a tag covers:

```sql
select name from foods where 'lactose' = any(food_groups) order by name;
```
