/**
 * A feed that asks `search_catalog` once per store, with one cursor per store, and mixes the
 * answers. One request for all stores orders by id, and a scrape adds one store's rows as a
 * block, so a page of it usually holds a single store.
 */
import { Product } from '../types';
import { supabase } from './supabase';
import { spreadByStore } from '../utils/discoveryFeed';
import { normalizeProduct, ProductRow } from '../utils/normalizeProduct';
import { buildFilterArgs } from '../utils/searchFilters';

export type Cursor = { rank: number; id: number };

/** Where one store is in its list. `null` as a store means all stores together. */
export type StoreState = { store: string | null; cursor: Cursor | null; done: boolean };

export function cursorAfter(rows: ProductRow[]): Cursor | null {
  const last = rows[rows.length - 1];
  return last && last.rank != null && last.id != null ? { rank: Number(last.rank), id: Number(last.id) } : null;
}

/** The first page of each store. With no store list, asks for everything rather than show nothing. */
export function startStores(stores: string[]): StoreState[] {
  const targets: (string | null)[] = stores.length > 0 ? stores : [null];
  return targets.map(store => ({ store, cursor: null, done: false }));
}

/** The filter arguments shared by every store's request; the store is set per request. */
type FilterArgs = Omit<ReturnType<typeof buildFilterArgs>, 'stores'>;

async function fetchStorePage({ store, cursor }: StoreState, args: FilterArgs, pageSize: number) {
  const { data, error } = await supabase.rpc('search_catalog', {
    ...args,
    stores: store === null ? null : [store],
    page_size: pageSize,
    ...(cursor ? { cursor_rank: cursor.rank, cursor_id: cursor.id } : {}),
  });
  if (error) throw error;
  const rows = (data as ProductRow[] | null) ?? [];
  const nextCursor = cursorAfter(rows);
  const next: StoreState = { store, cursor: nextCursor, done: rows.length < pageSize || nextCursor === null };
  return { next, products: rows.map(normalizeProduct).filter((p): p is Product => p !== null) };
}

/** One request per store. A store whose request fails keeps its place and is asked again next time. */
export async function fetchStoreBatch(states: StoreState[], args: FilterArgs, pageSize: number) {
  const results = await Promise.allSettled(
    states.map(state => (state.done ? Promise.resolve(null) : fetchStorePage(state, args, pageSize)))
  );
  const products: Product[] = [];
  let error: unknown = null;
  let answered = 0;
  const next = results.map((result, i) => {
    if (result.status === 'rejected') {
      error = result.reason;
      console.error('Error loading products for a store:', result.reason);
      return states[i];
    }
    if (!result.value) return states[i];
    answered++;
    products.push(...result.value.products);
    return result.value.next;
  });
  const failed = error !== null;
  const noAnswer = failed && answered === 0;
  // With no answer at all, stop asking; a refresh starts again.
  const hasMore = !noAnswer && next.some(state => !state.done);
  return { next, products, hasMore, noAnswer, failed, error };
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
