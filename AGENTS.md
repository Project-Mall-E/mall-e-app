# Mall-E App – Agent Guidelines

This repo is an **Expo / React Native** mobile app (Mall-E). When writing or refactoring React Native or Expo code, follow the guidelines in:

- **.agents/skills/react-native-skills/AGENTS.md** – full best-practice rules and examples (lists, animations, UI, state, rendering, etc.)
- **.agents/skills/react-native-skills/SKILL.md** – quick reference and priority summary

These files are synced from [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills). To update them, run `npm run update:agent-skills` (see README).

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

`npm test` includes a check that every path named in this file and in `.cursor/rules/react-native-best-practices.mdc` exists (`scripts/agent-docs.test.js`).
