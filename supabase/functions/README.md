# Edge Functions

## Type check

`npm run typecheck`, ESLint and the Jest tests do not check the types of these files. CI checks them with Deno. To run the same check, install [Deno](https://docs.deno.com/runtime/getting_started/installation/) 2.9.10 (the version in `.github/workflows/test.yml`), then run this from the repository root:

```bash
deno check --no-config --no-lock --node-modules-dir=none 'supabase/functions/**/*.ts'
```

The command does not change the app's `node_modules`.

## delete-account

Deletes every file in the signed-in caller's `avatars` folder (subfolders included), then the auth user. If a file cannot be removed, it answers 500 and keeps the account. `profiles` and `store_favorites` rows go with the user through `ON DELETE CASCADE`.

An account with a password must send it as `current_password` in the JSON body. A missing password gets 400, a wrong one 403, and nothing is removed.

Deploy it together with the app update: app versions that send no password cannot delete a password account after this.

Also turn on "Require current password when changing password" in the dashboard (Authentication, Email provider). The app checks the password itself, but only this setting protects the Auth API.

Deploy it before any release that ships the Settings "Delete my account" button. Without it the app shows "Could not delete account".

Deploy (owner, interactive session): use the project-scoped `supabase` MCP `deploy_edge_function` with slug `delete-account` and `supabase/functions/delete-account/index.ts`, or run `supabase functions deploy delete-account`. Keep JWT verification on. Supabase sets `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` for deployed functions.

Check after deploy:
1. `list_edge_functions` shows `delete-account` as ACTIVE.
2. A POST with no token returns 401. A POST with a test user's token and no password returns 400.
3. With a throwaway test user (never a real account): sign in, add an avatar, delete from Settings, then check the `auth.users` row, the `profiles` row and the `avatars/<userId>/` files are gone and sign-in with the old password fails.
