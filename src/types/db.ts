/**
 * The database types the app uses: the generated ones (`database.ts`), with one correction. The generator
 * gives an optional SQL argument no `null`, but the database accepts it, and the app sends it.
 */
import type { Database as Generated } from './database';

type NullableOptional<Args> = string extends keyof Args
  ? Args
  : { [K in keyof Args]: Record<never, never> extends Pick<Args, K> ? Args[K] | null : Args[K] };

type Functions = Generated['public']['Functions'];

export type Database = {
  public: Omit<Generated['public'], 'Functions'> & {
    Functions: {
      [F in keyof Functions]: Omit<Functions[F], 'Args'> & { Args: NullableOptional<Functions[F]['Args']> };
    };
  };
};

export type TableRow<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Row'];

/** One row of the answer of a SQL function that returns a table. */
export type RpcRow<F extends 'search_catalog' | 'search_catalog_facets' | 'shuffled_products_by_store'> =
  Generated['public']['Functions'][F]['Returns'][number];
