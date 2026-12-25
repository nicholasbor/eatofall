# Build plan

Five milestones to a working MVP on both phones, roughly 4–8 weeks of evenings and weekends. Each one ships something usable before the next starts. Tick items off as they're done.

- [x] **M0 — Setup:** install Node.js (LTS), VS Code, Git; create the Expo TypeScript project (`npx create-expo-app@latest`); run it on the phone with Expo Go; create a Supabase project
  - [x] Expo TypeScript project created in `app/` (strict mode, Jest unit tests, `src/api.ts`, `src/logic/`, `src/screens/`)
  - [x] Install Node.js, VS Code and Git on your own machine
  - [x] Run the app on the phone with Expo Go
  - [x] Create the Supabase project
- [x] **M1 — Calorie calculator:** profile screen and target calculation with guardrails (`docs/calorie-logic.md`), on the phone only, with unit tests including the worked example
  - [x] Calculator logic and unit tests in `app/src/logic/` (`energy.ts`, `target.ts`, `macros.ts`)
  - [x] Profile screen showing the target and blocking unsafe goals (`app/src/screens/ProfileScreen.tsx`), saved on the phone
  - [x] Custom macros (grams) on the profile screen; calories are worked out from them and blocked outside the safe range
- [x] **M2 — Nutrition database:** import FSANZ data into Postgres; build alias, unit-conversion and food-group tags; write the ingredient lookup in SQL
  - [x] SQL migrations in `supabase/migrations/`: `foods`, `food_aliases`, `unit_conversions`, food group tags/rules/overrides, `refresh_food_tags()`, `match_ingredient()`
  - [x] FSANZ AFCD Release 3 import script (`scripts/import-fsanz`) and generated `supabase/seed/fsanz_foods.sql` (1,588 foods)
  - [x] Food group rules, ~200 aliases and 40 unit sizes in `supabase/seed/`; SQL tests in `supabase/tests/`
  - [x] Run the migrations, seeds and tests in the Supabase SQL editor (steps in `supabase/README.md`)
- [x] **M3 — Meal generation:** Edge Function that calls the LLM, validates JSON, enforces exclusions, matches ingredients, scales portions
  - [x] SQL migration `supabase/migrations/20261211120000_meal_generation.sql`: `recipes`, `meal_plans`, `meal_plan_entries`, `meal_generations` (with RLS), `match_ingredients()`, `start_meal_generation()` (daily limit), `save_meal_plan()`; SQL tests in `supabase/tests/meal_generation_tests.sql`
  - [x] Edge Function `supabase/functions/generate-meals/`: request checks, pantry matching and exclusions, Claude call with structured outputs, recipe checks, one retry of failed meals, portion scaling to ±5%, per-ingredient macro fitting with a hard ±5% macro limit; 50 Deno unit tests with a fake AI
  - [x] Try-it script `scripts/try-generate-meals/try.mjs` that signs in as a test user and calls the function
  - [x] Run the migration and tests, add the `ANTHROPIC_API_KEY` secret, deploy the function and try it (steps in `supabase/README.md`, "M3"); first real run 11 Dec: 2,000 kcal on a 2,000 target, macros within 10%, one AI call
  - [x] Table grants fix (`20261211130000_table_grants.sql`): newer Supabase projects don't auto-grant the API roles
  - Moved to M4: reuse saved and liked recipes before calling the AI (needs saving and liking)
- [ ] **M4 — Connect and ship:** sign-in, pantry, preferences, Today, meal detail, saved recipes and settings screens; `api.ts` wired to the backend; build a signed APK and install on both phones
  - [x] SQL migration `20261222090000_app_data.sql`: profiles, weight log, preferences, pantry, saved recipes, and the functions behind the endpoints; SQL tests in `supabase/tests/app_data_tests.sql`
  - [x] Edge Function `app-api`; `generate-meals` now reads the saved profile and pantry, and enforces the full safe range on the backend
  - [x] Saved and liked recipes are reused before calling the AI
  - [x] Sign-in, set-up, Today, Pantry, Meal detail, Saved recipes, Settings, Food preferences and About screens
  - [x] Packaged products (brought forward from V3): migration `20261222130000_packaged_products.sql`, import script `scripts/import-off`, search by name, barcode scanner
  - [x] Plan without the pantry, and say what you feel like eating: migration `20261223100000_common_ingredients.sql`, `seed/common_ingredients.sql`, choices on Today
  - [ ] Turn on planning without the pantry (`supabase/README.md`, "Planning without the pantry")
  - [ ] Turn on packaged products: migration, deploy both functions, load the products (`supabase/README.md`, "Packaged products")
  - [ ] Run the migration, deploy both functions, turn off sign-ups and make the accounts (`supabase/README.md`, "M4")
  - [ ] Try it on a phone with Expo Go
  - [ ] Build the signed APK and install it on both phones (`docs/build-apk.md`)
- [ ] **V2:** batch cooking, swap one meal, weight log
- [ ] **Later — Migrate backend:** FastAPI + Postgres on a Lightsail server, same endpoints, app points to the new URL
