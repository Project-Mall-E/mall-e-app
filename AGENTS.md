# Mall-E App – Agent Guidelines

This repo is an **Expo / React Native** mobile app (Mall-E). When writing or refactoring React Native or Expo code, follow the guidelines in:

- **.agents/skills/react-native-skills/AGENTS.md** – full best-practice rules and examples (lists, animations, UI, state, rendering, etc.)
- **.agents/skills/react-native-skills/SKILL.md** – quick reference and priority summary

These files are synced from [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills). To update them, run `npm run update:agent-skills` (see README).

## Native folders

- The committed `android/` and `ios/` folders are the source of truth for the native apps. Edit them by hand.
- Do **not** run `expo prebuild` (with or without `--clean`) over them. It removes the hand-made changes.
- A change in `app.json` alone does not reach the build. If you change `name`, `version`, `android.package`, `ios.bundleIdentifier`, `scheme`, `orientation`, `userInterfaceStyle`, `icon`, `android.adaptiveIcon`, `android.allowBackup`, `ios.supportsTablet`, the `expo-build-properties` values or the `expo-image-picker` texts, change the native files in the same commit. The "Native folders" section of `README.md` says which files.
- `src/config/nativeRelease.test.ts` checks name, version, app id, link scheme, orientation, interface style and photo text. The other settings have no check.

## Database

- New database files (migrations, rollbacks, SQL checks) go in the `supabase/` folder of the `Project-Mall-E/scripts` repository. It defines the whole database: catalog, profiles and avatar storage. Its README says how to build and check it.
- `src/types/database.ts` holds the database types. It is generated: do not edit it. After a database change, run `npm run db:types` (needs Docker and a `scripts` checkout; see `supabase/README.md`).
- Do not cast database rows. If a JSON value needs a shape, check it when you read it.
- The `delete-account` edge function is here, in `supabase/functions/`. See `supabase/functions/README.md` for how to deploy it.
- A database change goes live **before** the app version that needs it. Installed app versions keep calling the old database, so a change must not break them.

## Checks

Run these before you commit. CI runs them too (`.github/workflows/test.yml`).

```bash
npm ci
npm run typecheck
npm test
npx eslint .
npx cspell --no-progress "**/*.{js,ts,jsx,tsx}"
npm run audit:check
```

If you change a file in `supabase/functions/`, also run the Deno type check in `supabase/functions/README.md`.

`npm test` includes a check that every path named in this file and in `.cursor/rules/react-native-best-practices.mdc` exists (`scripts/agent-docs.test.js`).
