/**
 * A feed of products of each store, mixed. `shuffled_products_by_store` answers for every store in one
 * request, with one cursor per store. A seed sets the order of each store's products, so every fresh
 * load shows different ones and the pages of one load stay stable.
 */
import { Product } from '../types';
import { supabase } from './supabase';
import { spreadByStore } from '../utils/discoveryFeed';
import { normalizeProduct, ProductRow } from '../utils/normalizeProduct';
import { buildFilterArgs } from '../utils/searchFilters';

export type Cursor = { rank: number; id: number; match: number };

export function cursorAfter(rows: ProductRow[]): Cursor | null {
  const last = rows[rows.length - 1];
  return last && last.rank != null && last.id != null
    ? { rank: Number(last.rank), id: Number(last.id), match: Number(last.match_level ?? 0) }
    : null;
}

/** The most rows the database gives for one store. Asking for more would look like the end of a store. */
const MAX_ROWS_PER_STORE = 100;

/** Where a store's next page starts: the last product shown, and the oldest one of its recent pool. */
type StoreCursor = { id: number; floor: number; match?: number };

/** A page to ask for. `stores` is `null` for every store. */
export type FeedPage = {
  stores: string[] | null;
  cursors: Record<string, StoreCursor> | null;
  /** The same for every page of one load, so no product comes twice. */
  seed: number;
  /** If set, the newest so many products of each store come first. */
  recentPool: number | null;
};

/** The first page of a new load of the selected stores; with none selected, of every store. */
export function firstPage(stores: string[], recentPool: number | null = null): FeedPage {
  const seed = Math.floor(Math.random() * 2 ** 31);
  return { stores: stores.length > 0 ? stores : null, cursors: null, seed, recentPool };
}

/** The search arguments without the text and the stores: the feed has no text, and a page names its stores. */
type FilterArgs = Omit<ReturnType<typeof buildFilterArgs>, 'q' | 'stores'>;

/**
 * One request for one page of every store in `page`. `next` is `null` when no store has more.
 * Throws when the request fails.
 */
export async function fetchStoreBatch(page: FeedPage, filters: FilterArgs, rowsPerStore: number) {
  const pageSize = Math.min(rowsPerStore, MAX_ROWS_PER_STORE);
  const { data, error } = await supabase.rpc('shuffled_products_by_store', {
    ...filters,
    seed: page.seed,
    recent_pool: page.recentPool,
    stores: page.stores,
    page_size: pageSize,
    cursors: page.cursors,
  });
  if (error) throw error;
  const rows = (data as ProductRow[] | null) ?? [];

  const found = new Map<string, { count: number; last: StoreCursor }>();
  for (const row of rows) {
    if (row.store == null || row.id == null) continue;
    const count = (found.get(row.store)?.count ?? 0) + 1;
    // The rows of a store come in order, so the last one is where its next page starts.
    // With "prefer", products with no size information come last, so a page needs the level too.
    const match = filters.match_mode ? { match: Number(row.match_level ?? 0) } : {};
    found.set(row.store, { count, last: { id: Number(row.id), floor: Number(row.pool_floor ?? 0), ...match } });
  }
  // A store with fewer rows than asked for is finished. Leaving it out matters: a store with no
  // cursor starts again at its first product.
  const open = [...found].filter(([, store]) => store.count >= pageSize);
  const next: FeedPage | null =
    open.length > 0
      ? {
          ...page,
          stores: open.map(([name]) => name),
          cursors: Object.fromEntries(open.map(([name, store]) => [name, store.last])),
        }
      : null;

  return { next, products: rows.map(normalizeProduct).filter((p): p is Product => p !== null) };
}

/** How many products at the end of the list are from the same store as the last one. */
export function endRun(list: Product[]): { lastStore: string | null; lastStoreRun: number } {
  const last = list[list.length - 1];
  if (!last) return { lastStore: null, lastStoreRun: 1 };
  let run = 0;
  for (let i = list.length - 1; i >= 0 && list[i].store === last.store; i--) run++;
  return { lastStore: last.store, lastStoreRun: run };
}

/**
 * Appends `batch`, mixed by store, without moving the rows already on screen. The products that are
 * known to match the profile stay before those with no information.
 */
export function appendSpread(list: Product[], batch: Product[]): Product[] {
  const seen = new Set(list.map(p => p.item_link));
  // The link is the list key, so it must be unique within the batch too.
  const fresh = batch.filter(p => !seen.has(p.item_link) && !!seen.add(p.item_link));
  const known = fresh.filter(p => !p.match_level);
  const head = [...list, ...spreadByStore(known, endRun(list))];
  return [...head, ...spreadByStore(fresh.filter(p => !!p.match_level), endRun(head))];
}
