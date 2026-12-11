# eatofall

EATOFALL (placeholder name) is an Android app that turns body metrics and a goal into a safe daily calorie and macro target, then plans a day of meals from your pantry. See `CLAUDE.md` and `docs/` for the full spec.

## Run the app

```bash
cd app
cp .env.example .env   # Supabase URL and publishable key
npm install
npm start          # then scan the QR code with Expo Go on your phone
npm test           # unit tests
npm run typecheck  # TypeScript check
```

## Database

The Supabase schema, seed data and SQL tests live in `supabase/`; see `supabase/README.md` for how to set up the database.
