# Decision log

Newest first. Add a row for every new decision.

| Date | Decision | Why |
| --- | --- | --- |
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
