# Tech stack and architecture

Expo + TypeScript on the phone, Supabase as the backend for now, and a Haiku-tier Claude model for recipe writing. The backend moves to FastAPI + Postgres on a Lightsail server later, with the same endpoints.

```
Phone app (Expo + TS)
  │  api.ts is the only backend client
  ├──► Auth (sign-in)
  ├──► /app-api/... (profile, pantry, plans, recipes) ──► Postgres
  └──► POST /generate-meals ──► Claude API (Haiku): writes recipe JSON
            │  validate, match, scale
            ▼
         Postgres (foods, pantry, recipes, meal plans)
            ▲
         Nutrition sources: FSANZ (one-off import), Open Food Facts (imported)
```

The app never touches the database directly: every call goes through `api.ts` to a backend endpoint. That keeps the API key off the phone and makes the later migration a URL change.

| Layer | Now | Later |
| --- | --- | --- |
| App | Expo + TypeScript, Expo Router for navigation | Same |
| Local storage | AsyncStorage (sign-in, account cache for an offline target, today's meals for reading offline, ticked ingredients and the cooking step, timers, theme) | Same |
| Backend logic | Supabase Edge Functions (TypeScript) | FastAPI (Python) |
| Database | Supabase Postgres | Postgres in Docker on Lightsail |
| Auth | Supabase Auth | FastAPI auth (JWT) |
| AI | Claude API, Haiku tier | Same |
| Builds | EAS Build free tier or local builds | Same |

## Migration rules

1. The app never queries tables directly; everything goes through endpoints.
2. All backend calls live in `api.ts`; no Supabase SDK imports elsewhere.
3. Schema lives in SQL migration files in the repo.
4. Business logic lives in plain, testable functions.
5. Supabase Auth is used for login only; user data lives in our own tables keyed by `user_id`.

## Suggested repo layout

```
eatofall/
  CLAUDE.md
  docs/
  app/                  # Expo + TypeScript
    src/
      api.ts            # the only backend client
      app/              # Expo Router: one small file per screen address
      logic/            # calorie calc, macros, units (pure functions + tests)
      screens/          # the screens themselves
      state/            # who is signed in, and their account
  supabase/
    migrations/         # SQL schema files
    functions/
      generate-meals/   # Edge Function: plans a day of meals
      app-api/          # Edge Function: everything else the app needs
      _shared/          # code both use, including a copy of the calorie calculator
  scripts/
    import-fsanz/       # one-off data import
    import-off/         # packaged products from Open Food Facts; run again to refresh
```

## Distribution

Step by step: `docs/build-apk.md`.

- Sideload the APK onto both phones ("Install unknown apps" must be allowed; Play Protect may warn)
- Release APKs are signed with a keystore: back it up, or updates can't be installed over the old app
- Use Expo over-the-air updates for JavaScript-only changes

## Costs (2 users, about 180 generations a month, USD, checked 9 Dec 2026)

| Item | Now (Supabase) | Later (self-built, Lightsail) |
| --- | --- | --- |
| AI (Claude Haiku tier) | ~$0.20/month | ~$0.20/month |
| Backend + database | $0 (free tier) | ~$5/month |
| Expo / APK builds | $0 | $0 |
| Nutrition data | $0 | $0 |
| Google Play (optional) | $25 once | $25 once |
| **Total** | **~$0.20/month** | **~$5.20/month** |
