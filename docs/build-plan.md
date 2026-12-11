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
- [ ] **M2 — Nutrition database:** import FSANZ data into Postgres; build alias, unit-conversion and food-group tags; write the ingredient lookup in SQL
  - [x] SQL migrations in `supabase/migrations/`: `foods`, `food_aliases`, `unit_conversions`, food group tags/rules/overrides, `refresh_food_tags()`, `match_ingredient()`
  - [x] FSANZ AFCD Release 3 import script (`scripts/import-fsanz`) and generated `supabase/seed/fsanz_foods.sql` (1,588 foods)
  - [x] Food group rules, ~200 aliases and 40 unit sizes in `supabase/seed/`; SQL tests in `supabase/tests/`
  - [ ] Run the migrations, seeds and tests in the Supabase SQL editor (steps in `supabase/README.md`)
- [ ] **M3 — Meal generation:** Edge Function that calls the LLM, validates JSON, enforces exclusions, matches ingredients, scales portions
- [ ] **M4 — Connect and ship:** sign-in, pantry, preferences, Today, meal detail, saved recipes and settings screens; `api.ts` wired to the backend; build a signed APK and install on both phones
- [ ] **V2:** batch cooking, swap one meal, weight log
- [ ] **Later — Migrate backend:** FastAPI + Postgres on a Lightsail server, same endpoints, app points to the new URL
