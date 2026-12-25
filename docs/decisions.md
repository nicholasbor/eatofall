# Decision log

Newest first. Add a row for every new decision.

| Date | Decision | Why |
| --- | --- | --- |
| 22 Dec 2026 | Packaged products and barcode scanning moved from V3 into the MVP | Nick's call: finding your own groceries makes the pantry much easier to use |
| 22 Dec 2026 | Australian products are imported from Open Food Facts' daily export into `foods` (about 65,000), not looked up live | Their API bans search-as-you-type; our own copy is fast and works when their site is down. New products need a re-import |
| 22 Dec 2026 | A packaged product with no readable ingredient list is never offered to someone with an exclusion | Exclusions are blocks (rule 8), and only about 1 in 5 products has a list. The plain food is the way round it |
| 22 Dec 2026 | Product tags are worked out by the import script from the label, not by the SQL tag rules | The SQL rules read FSANZ names; run on a long ingredient list, their "unless" patterns would hide real allergens |
| 22 Dec 2026 | The products are loaded with the Supabase CLI (`npm run load`), not pasted | 10 MB of SQL is too big for the SQL editor |
| 22 Dec 2026 | The deficit is counted from the last weigh-in, not from today; an unchanged weight keeps its date | Otherwise the target drops daily and a goal at the earliest safe date is blocked the next day. The max-deficit block still applies in full |
| 22 Dec 2026 | The backend works out the calorie target from the saved profile, with a copy of the app's calculator (`_shared/logic`, kept identical by a unit test); `generate-meals` takes only the date | The safety rules hold whatever the app sends |
| 22 Dec 2026 | One Edge Function, `app-api`, serves every endpoint except meal generation; the work is done by SQL functions that run as the signed-in user | One thing to deploy; row-level security always applies; moves to FastAPI with the same paths |
| 22 Dec 2026 | No sign-up in the app, and sign-ups turned off in Supabase; accounts are made in the dashboard | Two known users; stops strangers using the AI budget |
| 22 Dec 2026 | Pantry items are picked from the food search, so each one is linked to a food in the database | No guessing at generation time; replaces free text that might not match |
| 22 Dec 2026 | A saved recipe is reused only if every ingredient is in the pantry and it wasn't eaten that day or in the 2 days before; if the day then misses its target, it is planned again without saved recipes | Favourites come back without days repeating, and ±5% still holds |
| 22 Dec 2026 | Expo Router for navigation, with thin route files in `app/src/app` and the screens in `app/src/screens` | Expo's recommended router; screens stay easy to test |
| 22 Dec 2026 | APKs are built with EAS Build (profile `phone` in `app/eas.json`); Android package id `com.eatofall` | Free tier is enough; Expo keeps the signing key, so updates install over the old app. The id is separate from the app's name and can't change once installed |
| 11 Dec 2026 | A meal is rejected (and asked for again) if its name mentions a pantry item that isn't in its ingredients, e.g. "Apple porridge" made with banana | The live run named a dish after a food it didn't use; names must not mislead |
| 11 Dec 2026 | Foods FSANZ lacks are hand-entered in `seed/extra_foods.sql` with `source = 'extra'`, values from USDA FoodData Central (available carbs = total − fibre); dragon fruit first | Common Australian supermarket foods shouldn't be dropped; USDA data is public domain |
| 11 Dec 2026 | Macros are a hard ±5% limit (was ±10% soft), aiming for about 1%; a day that misses gets one more AI call with the misses as feedback (3 AI calls at most per request), then is refused | Nick's call after the first live runs; prompt-only couldn't get there (live days were 8–18% off), code fitting gets the real day within 3% |
| 11 Dec 2026 | Macros are fitted in code: each ingredient (except salt, pepper, water) gets a multiplier within 0.5×–1.5×, chosen by least squares on the day's protein, fat and carbs plus each meal's calories; the AI also gets fat and carb guides per meal | The first live day was fat +18% with calories spot on; only code can hit macros reliably (rule 1), and per-ingredient bounds keep recipes recognisable |
| 11 Dec 2026 | Every migration grants table rights explicitly (`service_role` reads the food tables; `authenticated` gets select/insert/update/delete on its own tables, select on `meal_generations`) | Newer Supabase projects don't auto-grant the API roles on new public tables; RLS still limits which rows |
| 11 Dec 2026 | M3 model is `claude-haiku-5-5` (current Haiku), effort `medium`, with structured outputs (`output_config.format` from a zod schema) | Keeps the Haiku-tier decision; structured outputs guarantee the JSON shape, so retries are only for content problems |
| 11 Dec 2026 | The AI only sees pantry items that matched a food confidently and aren't excluded, and must use those names exactly; salt, black pepper and water are always allowed | Every recipe ingredient then has nutrition data, and the pantry check is an exact name check instead of fuzzy guessing |
| 11 Dec 2026 | Pantry items with no confident match, or excluded, are returned as `flags` for the user instead of being guessed | Follows "no confident match → flag it" |
| 11 Dec 2026 | At most 2 AI calls per generation: the first, then one retry for only the meals that failed (bad JSON, wrong ingredient, exclusion, or needing more than 0.5×–1.5× scaling), with the reasons | Matches "retries once" and keeps cost and wait time bounded |
| 11 Dec 2026 | Day split by slot weights breakfast 25, lunch 30, dinner 35, snack 10 (normalised); 1 meal = dinner, 2 = lunch and dinner, 3 = all; up to 3 snacks | Simple, predictable shares; slot targets always add up to the day |
| 11 Dec 2026 | Rounding: 5 g steps, whole grams under 10 g, whole eggs; then the whole day is nudged back within ±5% if rounding pushed it out | Sensible amounts without breaking the hard ±5% rule |
| 11 Dec 2026 | Portions are scaled on calories first; macros more than ±10% off produce warnings, not a block (macro fitting added later the same day, see above) | Macros are a soft target in `docs/calorie-logic.md` |
| 11 Dec 2026 | The daily limit (10 per rolling 24 hours, capped at 10 in SQL) counts every attempt in a `meal_generations` log, including failures | Failed attempts still cost an AI call; a log written only by SECURITY DEFINER functions can't be edited to dodge the limit |
| 11 Dec 2026 | A day can be generated more than once; `meal_plans` keeps every version and the newest per date is current | Simple history, nothing overwritten |
| 11 Dec 2026 | Until M4 the request carries the pantry, target and preferences; the function only checks the target against the absolute 1,200 kcal floor and the macro sum | The full per-user safe range needs the profile, which moves to the backend in M4 |
| 11 Dec 2026 | Edge Function auth via `@supabase/server`'s `withSupabase({ auth: "user" })`; user data written as the signed-in user (RLS applies), food lookup with the admin client | Supabase's current recommended wrapper; the backend key is used only for the backend-only food tables |
| 11 Dec 2026 | Deploy with `npx supabase@3 functions deploy --use-api` (no Docker); unit tests run with `deno test` | Works the same on Mac and Windows without installing Docker |
| 11 Dec 2026 | FSANZ AFCD Release 3 is loaded by a script that turns the Excel file into a re-runnable SQL upsert file (`scripts/import-fsanz` → `supabase/seed/fsanz_foods.sql`), run in the SQL editor | No database password or service key on the import side; the same file loads any copy of the database |
| 11 Dec 2026 | Generated FSANZ seed SQL is committed to the repo | Repo is private; the licence only asks for share-alike if the edited table is shared publicly |
| 11 Dec 2026 | kcal per 100 g = FSANZ "energy with dietary fibre" kJ ÷ 4.184; carbs = "available carbohydrate, with sugar alcohols" | Uses FSANZ's own energy figure; available carbs is what the 4 kcal/g rule applies to |
| 11 Dec 2026 | Food group tags come from a rules table (classification code and name patterns) applied by `refresh_food_tags()`, not hand-tagged | 1,600 foods; fixing a wrong tag is one rule change and a re-run |
| 11 Dec 2026 | Lactose comes from FSANZ's measured lactose (≥ 0.5 g per 100 g), or dairy with no figure; never foods named lactose free. Oats count as gluten | Matches the spec (milk, cream, soft cheese, yoghurt, butter; aged cheese is fine). Tagging leans towards excluding: exclusions are blocks, not warnings |
| 11 Dec 2026 | Ingredient lookup is the SQL function `match_ingredient`: an exact alias or name scores 1; otherwise a trigram score (0.6 word similarity + 0.4 similarity), +0.15 when the FSANZ name's first word is in the ingredient, +0.05 for raw unless the name says cooked; only rank 1 with score ≥ 0.8 is confident | Tested on about 100 everyday ingredient names; below 0.8 too many wrong foods slipped through. Anything not confident is flagged to the user, never guessed |
| 11 Dec 2026 | About 200 hand-picked aliases map everyday names to one plain FSANZ entry ("milk" → regular-fat cow's milk, "egg" → whole raw egg); fuzzy alias matches are skipped when the ingredient says cooked | Fuzzy matching alone picks odd variants (chocolate milk, egg yolk); aliases point at raw foods |
| 11 Dec 2026 | Unit sizes use Australian measures (tbsp = 20 mL, tsp = 5 mL, cup = 250 mL) and typical edible weights (egg 50 g, banana 120 g) | The app is for Australian users and products |
| 11 Dec 2026 | A food with lactose (≥ 0.5 g/100 g in FSANZ) is also tagged dairy; single-food fixes go in `food_group_overrides` | Lactose only comes from milk; FSANZ lists lactose in one boiled potato, which the override removes |
| 11 Dec 2026 | Nutrition tables have RLS with no policies; lookup functions are service_role only | The app never reads tables directly (rule 3); Edge Functions use service_role on the backend |
| 11 Dec 2026 | Impeccable design skill installed in the repo only, no auto-check hook, telemetry off | Design help on request without slowing every edit; no usage data sent |
| 11 Dec 2026 | Palette "Slate & sage" (#4A6580 / #8FAE9A), font Plus Jakarta Sans, light + dark mode following the system | Calm, readable and food-friendly; "Dusty blue & sand" and "Deep navy & mist" kept in DESIGN.md to try later |
| 11 Dec 2026 | All styling values come from one theme module (`app/src/theme`), with WCAG AA contrast checked by unit tests | Swap colours or fonts in one place without breaking readability |
| 10 Dec 2026 | App scaffolded in `app/` from Expo's blank TypeScript template (SDK 58), with Jest via `jest-expo` | Smallest starting point to learn from; unit tests ready for the M1 calorie logic |
| 10 Dec 2026 | Move the project into Claude Code with Markdown docs | Spec lives next to the code |
| 10 Dec 2026 | Placeholder app name: EATOFALL | Lets work continue; final name still open |
| 10 Dec 2026 | Batch cooking: user assigns portions to chosen days and meal slots (V2) | Cook once, eat several times, with the rest of each day planned around it |
| 10 Dec 2026 | Dietary preferences in the MVP: liked and disliked cuisines, excluded ingredients and groups (e.g. lactose) | Exclusions are cheap to enforce in code and matter for every generated recipe |
| 10 Dec 2026 | Metric by default, imperial as an option; stored in metric | One unit system in the database, converted only for display |
| 10 Dec 2026 | Each user has their own pantry | Users shop and cook separately |
| 10 Dec 2026 | Meals and snacks per day chosen by the user | Fits different eating routines |
| 10 Dec 2026 | Users can set custom macro targets | Supports recomposition and personal preferences |
| 10 Dec 2026 | Recipes can be liked, saved and reused without an AI call | Saves cost and keeps favourite meals |
| 10 Dec 2026 | Recipes have configurable servings | Cook for more than one person |
| 10 Dec 2026 | Calories within ±5% of target | Accurate enough to be useful without impossible portions |
| 10 Dec 2026 | FSANZ data is allowed in the app, with attribution | Licence based on CC BY-SA 3.0 Australia permits reuse |
| 10 Dec 2026 | Three goal types: lose fat, body recomposition, maintenance | Covers both users' goals, not only weight loss |
| 10 Dec 2026 | Unsafe goals and calorie targets are blocked, not just warned | Floor, max deficit and BMI ≥ 18.5 checks keep every target in a safe range |
| 9 Dec 2026 | Start on Supabase, migrate to a self-built backend later | Free and fast to start; Postgres underneath makes the move easy |
| 9 Dec 2026 | Self-built backend later = FastAPI + Postgres on a ~US$5 Lightsail server | Cheapest real backend; good practice for data engineering |
| 9 Dec 2026 | Expo + TypeScript for the app | One codebase, easy APK builds, over-the-air updates |
| 9 Dec 2026 | AI-generated recipes, calories calculated in code | AI is good at recipes, unreliable at arithmetic |
| 9 Dec 2026 | Haiku-tier model | About US$0.20/month for 2 users; quality is enough when code does the maths |
| 9 Dec 2026 | Distribute by direct APK install for 2 users | No Play Store fee or review needed yet |
| 11 Dec 2026 | Supabase URL and publishable key committed in `app/.env.example` as `EXPO_PUBLIC_*` vars; `.env` is git-ignored | Publishable keys are public by design; secret keys stay on the backend only |
| 11 Dec 2026 | A custom calorie target's lower bound is TDEE − max deficit, not just the floor | Stricter than the floor alone: a custom target can't get round the deficit cap |
| 11 Dec 2026 | Recomposition suggests 10% below TDEE (middle of 5–15%); maintenance suggests TDEE | A sensible default the user can change within the band |
| 11 Dec 2026 | Default macros: protein 2.0 g/kg (lose fat), 2.2 (recomposition), 1.6 (maintenance); fat 25% of calories; carbs the rest | Inside the doc's ranges; higher protein in a deficit helps keep muscle |
| 11 Dec 2026 | Calculator functions take today's date as a 'YYYY-MM-DD' input instead of reading the clock | Tests give the same answer every day; no time-zone surprises |
| 11 Dec 2026 | Until M4, the profile is saved on the phone with AsyncStorage (`app/src/storage/profileStorage.ts`) | M1 runs with no backend; only one file changes when it moves behind `api.ts` |
| 11 Dec 2026 | Profile stores date of birth, not age; dates are typed as DD/MM/YYYY | Age stays right as birthdays pass; a date picker can come later |
| 11 Dec 2026 | Screen tests use React Native Testing Library | Checks blocks and saving without a phone |
| 11 Dec 2026 | Units switch by tapping a unit (cm, kg, ft, lb) next to a field; no separate Units section | Fewer controls on the profile screen; the whole form switches together |
| 11 Dec 2026 | Custom calories and macros are set on the profile screen (not M4 Settings), in grams; carbs refill when calories, protein or fat change | Nick wanted it now; the safe range still blocks out-of-range targets |
| 11 Dec 2026 | In-app theme choice (Match phone / Light / Dark) via a small icon on the profile screen, saved on the phone, applied with `Appearance.setColorScheme` | Lets each user override the phone; moves into a settings pop-up later |
| 11 Dec 2026 | Custom targets: the user enters only protein, fat and carbs (g); calories = 4P + 9F + 4C, recalculated on every change | Calories and macros can never disagree; replaces typing calories and refilling carbs. The safe-range block applies to the worked-out calories |
| 22 Dec 2026 | Five skills copied into `.claude/skills` (unslop, prompt-master, grill-me with its helper grilling, i-have-adhd, skill-creator); Understand-Anything switched on as a plugin in `.claude/settings.json` | Copies stay fixed until we choose to update them. Understand-Anything needs its full code to run, so it can only be installed as a plugin |
| 22 Dec 2026 | Deleting a recipe also deletes the meal plan entries that use it (`ON DELETE CASCADE`) | Deleting a user deletes their recipes, and the old foreign key blocked that. The app itself never deletes recipes |
| 23 Dec 2026 | Planning without the pantry offers the AI a fixed list of about 230 common foods, not any ingredient it can name | Every ingredient needs the right calories and food group tags; guessing foods from names was tested and got some confidently wrong |
| 23 Dec 2026 | When the user says what they feel like eating, saved recipes aren't reused for that day | A saved recipe would ignore what they asked for |
| 25 Dec 2026 | Three more skills copied into `.claude/skills`: UI UX Pro Max 2.15.0 (without its tests and unused data), Humanizer 5.0.2, and the compact release of Taste Skill 2.6.0, each with EATOFALL rules at the top | The full Taste Skill is 122 MB and adds a check that runs after every Claude reply; the compact one has neither. The rules keep the safety blocks in place; skills may suggest changes to the approved look but never apply them without Nick's OK. UI UX Pro Max runs automatically on screen changes, Taste Skill on web pages |
