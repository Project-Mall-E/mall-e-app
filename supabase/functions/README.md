# Edge Functions

## delete-account

Deletes the signed-in caller's avatar files and auth user. `profiles` and `store_favorites` rows go with the user through `ON DELETE CASCADE`.

Deploy it before any release that ships the Settings "Delete my account" button. Without it the app shows "Could not delete account".

Deploy (owner, interactive session): use the project-scoped `supabase` MCP `deploy_edge_function` with slug `delete-account` and `supabase/functions/delete-account/index.ts`, or run `supabase functions deploy delete-account`. Keep JWT verification on. Supabase sets `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` for deployed functions.

Check after deploy:
1. `list_edge_functions` shows `delete-account` as ACTIVE.
2. A POST with no token returns 401.
3. With a throwaway test user (never a real account): sign in, add an avatar, delete from Settings, then check the `auth.users` row, the `profiles` row and the `avatars/<userId>/` files are gone and sign-in with the old password fails.
