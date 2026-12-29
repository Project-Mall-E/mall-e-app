# Supabase in this repository

Only the `delete-account` edge function is here. See [functions/README.md](functions/README.md).

The database files (schema, migrations, rollbacks and SQL checks) are in the `supabase/` folder of
[Project-Mall-E/scripts](https://github.com/Project-Mall-E/scripts/tree/main/supabase).

The app's database types, `src/types/database.ts`, are generated from those files. After a database
change, update your `scripts` checkout and run this in the root of this repository (needs Docker):

```bash
npm run db:types                     # scripts checkout next to this one
npm run db:types -- /path/to/scripts
```
