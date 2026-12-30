/** A stand-in for the Supabase tables of the saved items, kept in memory. */
type Row = Record<string, unknown>;

const KEYS: Record<string, string[]> = {
  store_favorites: ['user_id', 'store_name'],
  product_favorites: ['user_id', 'item_link'],
  lists: ['id'],
  list_items: ['list_id', 'item_link'],
};

export function createFakeAccount() {
  const tables: Record<string, Row[]> = {
    store_favorites: [],
    product_favorites: [],
    lists: [],
    list_items: [],
    products: [],
    profiles: [],
  };
  const state = {
    session: 'account-a' as string | null,
    offline: false,
    /** The number of writes that still work before the connection drops. */
    writesLeft: Infinity,
    /** Writes to these tables are refused, as by a limit. */
    full: new Set<string>(),
    /** The tables read, one entry for each request. */
    reads: [] as string[],
  };
  let clock = 0;

  const from = (table: string) => {
    let action: 'select' | 'upsert' | 'delete' = 'select';
    let row: Row = {};
    let span: [number, number] | null = null;
    let single = false;
    const filters: ((r: Row) => boolean)[] = [];
    const orders: { column: string; ascending: boolean }[] = [];

    const visible = (r: Row) => {
      if (table === 'products') return true;
      if (table === 'profiles') return r.id === state.session;
      if (table !== 'list_items') return r.user_id === state.session;
      return tables.lists.some((l) => l.id === r.list_id && l.user_id === state.session);
    };
    const run = () => {
      if (state.offline) return { data: null, error: { message: 'Network request failed', code: '' } };
      if (action !== 'select') {
        if (state.writesLeft <= 0) return { data: null, error: { message: 'Network request failed' } };
        state.writesLeft--;
      }
      if (action === 'upsert') {
        if (state.full.has(table))
          return { data: null, error: { message: 'no more', code: '23514' } };
        const added: Row = { created_at: new Date(++clock).toISOString(), ...row };
        if (!visible(added))
          return { data: null, error: { message: 'row-level security', code: '42501' } };
        if (!tables[table].some((r) => KEYS[table].every((k) => r[k] === added[k])))
          tables[table].push(added);
        return { data: null, error: null };
      }
      const matches = tables[table].filter((r) => visible(r) && filters.every((f) => f(r)));
      if (action === 'delete') {
        tables[table] = tables[table].filter((r) => !matches.includes(r));
        // As the database does with the items of a deleted list.
        tables.list_items = tables.list_items.filter((i) =>
          tables.lists.some((l) => l.id === i.list_id)
        );
        return { data: null, error: null };
      }
      state.reads.push(table);
      matches.sort((a, b) => {
        for (const { column, ascending } of orders) {
          const [x, y] = [String(a[column]), String(b[column])];
          if (x !== y) return (x < y ? -1 : 1) * (ascending ? 1 : -1);
        }
        return 0;
      });
      const rows = span ? matches.slice(span[0], span[1] + 1) : matches;
      return { data: single ? (rows[0] ?? null) : rows, error: null };
    };

    const query = {
      select: () => query,
      upsert: (value: Row) => {
        action = 'upsert';
        row = value;
        return query;
      },
      delete: () => {
        action = 'delete';
        return query;
      },
      eq: (column: string, value: unknown) => {
        filters.push((r) => r[column] === value);
        return query;
      },
      in: (column: string, values: unknown[]) => {
        filters.push((r) => values.includes(r[column]));
        return query;
      },
      order: (column: string, options?: { ascending: boolean }) => {
        orders.push({ column, ascending: options?.ascending ?? true });
        return query;
      },
      range: (first: number, last: number) => {
        span = [first, last];
        return query;
      },
      maybeSingle: () => {
        single = true;
        return query;
      },
      then: (resolve: (value: unknown) => unknown, reject?: (error: unknown) => unknown) =>
        Promise.resolve().then(run).then(resolve, reject),
    };
    return query;
  };

  const client = {
    auth: {
      getSession: async () => ({
        data: { session: state.session ? { user: { id: state.session } } : null },
        error: null,
      }),
    },
    from,
  };
  return { client: client as never, tables, state };
}

/** The catalog row of a product from `makeProduct`. */
export const catalogRow = (n: number, price: number = n) => ({
  item_link: `https://example.test/item/${n}`,
  item_name: `Item ${n}`,
  item_image_link: `https://example.test/${n}.png`,
  item_image_links: [`https://example.test/${n}.png`],
  item_descriptions: [],
  store: `Store${n}`,
  price_text: `$${price}.00`,
  price_amount: price,
  original_price_amount: null,
  on_sale: false,
  color_name: null,
  style_group_id: null,
  product_tags: [],
});
