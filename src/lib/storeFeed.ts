/**
 * A feed of the newest products of each store, mixed. `newest_products_by_store` answers for every
 * store in one request, with one cursor per store. One list of all stores by id would not do: a
 * scrape adds one store's rows as a block, so a page of it usually holds a single store.
 */
import { Product } from '../types';
import { supabase } from './supabase';
import { spreadByStore } from '../utils/discoveryFeed';
import { normalizeProduct, ProductRow } from '../utils/normalizeProduct';
import { buildFilterArgs } from '../utils/searchFilters';

export type Cursor = { rank: number; id: number };

export function cursorAfter(rows: ProductRow[]): Cursor | null {
  const last = rows[rows.length - 1];
  return last && last.rank != null && last.id != null ? { rank: Number(last.rank), id: Number(last.id) } : null;
}

/** The most rows the database gives for one store. Asking for more would look like the end of a store. */
const MAX_ROWS_PER_STORE = 100;

/** A page to ask for: its stores (`null` is every store) and the last id shown of each. */
export type FeedPage = { stores: string[] | null; cursors: Record<string, number> | null };

/** The first page of the selected stores; with none selected, of every store. */
export function firstPage(stores: string[]): FeedPage {
  return { stores: stores.length > 0 ? stores : null, cursors: null };
}

/** The search arguments without the text and the stores: the feed has no text, and a page names its stores. */
type FilterArgs = Omit<ReturnType<typeof buildFilterArgs>, 'q' | 'stores'>;

/**
 * One request for one page of every store in `page`. `next` is `null` when no store has more.
 * Throws when the request fails.
 */
export async function fetchStoreBatch(page: FeedPage, filters: FilterArgs, rowsPerStore: number) {
  const pageSize = Math.min(rowsPerStore, MAX_ROWS_PER_STORE);
  const { data, error } = await supabase.rpc('newest_products_by_store', {
    ...filters,
    stores: page.stores,
    page_size: pageSize,
    cursors: page.cursors,
  });
  if (error) throw error;
  const rows = (data as ProductRow[] | null) ?? [];

  const found = new Map<string, { count: number; lastId: number }>();
  for (const row of rows) {
    if (row.store == null || row.id == null) continue;
    const count = (found.get(row.store)?.count ?? 0) + 1;
    // The rows of a store come newest first, so the last one is where its next page starts.
    found.set(row.store, { count, lastId: Number(row.id) });
  }
  // A store with fewer rows than asked for is finished. Leaving it out matters: a store with no
  // cursor starts again at its newest product.
  const open = [...found].filter(([, store]) => store.count >= pageSize);
  const next: FeedPage | null =
    open.length > 0
      ? {
          stores: open.map(([name]) => name),
          cursors: Object.fromEntries(open.map(([name, store]) => [name, store.lastId])),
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

/** Appends `batch`, mixed by store, without moving the rows already on screen. */
export function appendSpread(list: Product[], batch: Product[]): Product[] {
  const seen = new Set(list.map(p => p.item_link));
  // The link is the list key, so it must be unique within the batch too.
  const fresh = batch.filter(p => !seen.has(p.item_link) && !!seen.add(p.item_link));
  return [...list, ...spreadByStore(fresh, endRun(list))];
}
