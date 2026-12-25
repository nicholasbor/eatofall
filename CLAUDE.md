# EATOFALL

EATOFALL (placeholder name) is an Android app (APK, sideloaded onto Samsung phones) for 2 users. It turns body metrics and a goal into a safe daily calorie and macro target, then generates a day of meals from the ingredients in the user's pantry that hits that target.

## Where the details live

Read the relevant doc before working on an area:

| Doc | Covers |
| --- | --- |
| `docs/product-spec.md` | Goals, users, features by phase, screens, dietary preferences, batch cooking |
| `docs/calorie-logic.md` | BMR/TDEE formulas, goal types, safe calorie range, validation rules, macros |
| `docs/recipe-generation.md` | AI flow, JSON contract, portion scaling, servings, nutrition data, ingredient matching, licences |
| `docs/architecture.md` | Tech stack, architecture, migration rules, costs |
| `docs/data-model.md` | Postgres tables |
| `docs/build-apk.md` | Building the signed APK and installing it on a phone |
| `docs/build-plan.md` | Milestones and current status |
| `docs/decisions.md` | Decision log (add a row for every new decision) |
| `PRODUCT.md` | Product context for design work (users, purpose, accessibility) |
| `DESIGN.md` | Visual design system: palette, type, spacing, components. Values live in `app/src/theme/tokens.ts` |

## Tech stack

- **App:** Expo (React Native) + TypeScript, Android only for now
- **Backend now:** Supabase (Postgres, Auth for login only, Edge Functions in TypeScript/Deno)
- **Backend later:** FastAPI (Python) + Postgres in Docker on a ~US$5/month Lightsail server
- **AI:** Claude API, Haiku-tier model, called only from the backend
- **Nutrition data:** FSANZ Australian Food Composition Database + Open Food Facts

## Hard rules

1. **The AI never does arithmetic.** The LLM writes recipes as JSON with ingredient amounts in grams. Calories and macros are always calculated in our code from the nutrition database. Never show the model's own nutrition numbers.
2. **Safety guardrails are blocks, not warnings.** Calorie targets must stay inside the safe range in `docs/calorie-logic.md`. Users must be 18+, and goal BMI must be ≥ 18.5. Do not weaken these checks.
3. **The app never queries database tables directly.** Every backend call goes through endpoints (e.g. `POST /generate-meals`), and every call lives in one module: `app/src/api.ts`. No Supabase SDK imports anywhere else.
4. **The API key never ships in the APK.** LLM calls happen only on the backend.
5. **Schema changes are SQL migration files** in the repo, never edits made only in the Supabase dashboard.
6. **Business logic lives in plain, testable functions** (calorie calculator, portion scaling, ingredient matching, unit conversion), separate from framework code. Write unit tests for them. The calculator files in `app/src/logic` are copied to the backend: after changing one, run `node scripts/sync-shared-logic/sync.mjs`.
7. **Store everything in metric.** Convert to imperial only for display.
8. **Dietary exclusions are enforced in code.** Reject any generated recipe that contains an excluded ingredient or group, whatever the prompt said.

## Conventions

- **UI styling:** take every colour, font, size, radius and spacing value from `app/src/theme` (`useTheme()`); never hard-code them in screens. Light and dark mode are both required.
- **Design skill:** Impeccable is installed in `.claude/skills/impeccable` with no hooks. Run it only when Nick asks (`/impeccable shape|critique|polish …`). Telemetry is off in `.impeccable/config.json`.
- **Other design and writing skills:** use `/ui-ux-pro-max` automatically on every change to an app screen or component, to check ease of use and accessibility. Use `/design-taste-frontend` (Taste Skill) automatically for web pages only, not the app. Impeccable and unslop still run only when Nick asks. They may suggest changes to the approved look but never apply them without Nick's OK. `/humanizer` makes app text sound natural. Each has an "EATOFALL rules" section at the top of its `SKILL.md`; keep it when updating the skill.
- TypeScript strict mode in both the app and the Edge Functions
- Units in names: `weight_kg`, `height_cm`, `kcal_per_100g`
- Calorie target accuracy: ±5% for calories and ±5% for each macro, both hard (macros aim for about 1%)
- Australian English in UI text; Australian supermarket products (Woolworths, Coles)

## The developer

Software engineer with a strong Oracle SQL / PL/SQL background, new to TypeScript, React Native and mobile development, and interested in data engineering. Explain React/TypeScript concepts briefly when introducing them. SQL can be written at an advanced level.
