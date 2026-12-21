# Building the APK

An APK is the installable file for Android. Expo builds it on their servers (EAS Build, free tier), so you don't need Android Studio. Do the steps in `supabase/README.md`, "M4", first, and try the app in Expo Go before building.

Run everything from the `app` folder.

## Once only

1. Make a free account at https://expo.dev/signup.
2. Sign in on your computer: `npx eas-cli@28 login`
3. Link this project to your Expo account: `npx eas-cli@28 init`. It adds a project ID to `app.json`; commit that change.

## Each build

```bash
npx eas-cli@28 build --platform android --profile phone
```

- The first time, it asks to generate a new Android Keystore. Say **yes**. The keystore is the signature that proves updates come from you.
- The build runs on Expo's servers, and the command shows a link and a QR code when it's done. The version number goes up by itself.

## Installing on a phone

1. Open the link or scan the QR code on the phone, and download the APK.
2. Android asks to allow installs from your browser: allow it, then tap **Install**. Play Protect may warn that it doesn't know the developer.
3. To update later, install the new APK over the old one. Your sign-in stays.

## Back up the signing key

Expo keeps the keystore for you, but save a copy: `npx eas-cli@28 credentials --platform android`, choose the `phone` profile, then the option to download the keystore. Keep the file and its passwords somewhere safe, never in the repo. Without the key, an update can't be installed over the old app.

## What the build uses

The Supabase URL and publishable key come from `app/eas.json`, because `.env` isn't in Git and so never reaches Expo's servers. Both values are public by design. If they change, update `eas.json` and `.env.example` together.
