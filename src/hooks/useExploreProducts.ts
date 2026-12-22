import { useState, useEffect, useRef, useCallback } from 'react';
import { Product } from '../types';
import { supabase } from '../lib/supabase';
import { useStores } from './useStores';
import { spreadByStore } from '../utils/discoveryFeed';
import { normalizeProduct, ProductRow } from '../utils/normalizeProduct';
import { buildFilterArgs, EMPTY_FILTERS } from '../utils/searchFilters';

/** Rows asked from each store per request. */
export const EXPLORE_STORE_PAGE_SIZE = 20;

/** Where one store is in its list. `null` as a store means all stores together. */
type StoreState = { store: string | null; cursor: { rank: number; id: number } | null; done: boolean };

async function fetchStorePage({ store, cursor }: StoreState) {
  const { data, error } = await supabase.rpc('search_catalog', {
    ...buildFilterArgs('', { ...EMPTY_FILTERS, stores: store === null ? [] : [store] }),
    page_size: EXPLORE_STORE_PAGE_SIZE,
    ...(cursor ? { cursor_rank: cursor.rank, cursor_id: cursor.id } : {}),
  });
  if (error) throw error;
  const rows = (data as ProductRow[] | null) ?? [];
  const last = rows[rows.length - 1];
  const next: StoreState = {
    store,
    cursor: last && last.rank != null && last.id != null ? { rank: Number(last.rank), id: Number(last.id) } : null,
    done: false,
  };
  next.done = rows.length < EXPLORE_STORE_PAGE_SIZE || next.cursor === null;
  return { next, products: rows.map(normalizeProduct).filter((p): p is Product => p !== null) };
}

/** One request per store. A store whose request fails keeps its place and is asked again next time. */
async function fetchBatch(states: StoreState[]) {
  const results = await Promise.allSettled(states.map(state => (state.done ? Promise.resolve(null) : fetchStorePage(state))));
  const products: Product[] = [];
  let failed = 0;
  let answered = 0;
  const next = results.map((result, i) => {
    if (result.status === 'rejected') {
      failed++;
      console.error('Error loading products for a store:', result.reason);
      return states[i];
    }
    if (!result.value) return states[i];
    answered++;
    products.push(...result.value.products);
    return result.value.next;
  });
  const noAnswer = failed > 0 && answered === 0;
  // With no answer at all, stop asking; a refresh starts again.
  const hasMore = !noAnswer && next.some(state => !state.done);
  return { next, products, hasMore, noAnswer, failed: failed > 0 };
}

/** Appends `batch`, mixed by store, without moving the rows already on screen. */
function appendSpread(list: Product[], batch: Product[]): Product[] {
  const seen = new Set(list.map(p => p.item_link));
  // The link is the list key, so it must be unique within the batch too.
  const fresh = batch.filter(p => !seen.has(p.item_link) && !!seen.add(p.item_link));
  const lastStore = list.length ? list[list.length - 1].store : null;
  let lastStoreRun = 0;
  for (let i = list.length - 1; i >= 0 && list[i].store === lastStore; i--) lastStoreRun++;
  return [...list, ...spreadByStore(fresh, { lastStore, lastStoreRun })];
}

/**
 * The Explore feed: the newest products of each selected store (every store when none is selected).
 * Asking store by store means a store with no recent products is still in the feed.
 */
export const useExploreProducts = (selectedStores: string[]) => {
  const { stores, loading: storesLoading, refetch: refetchStores } = useStores();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [failed, setFailed] = useState(false);
  /** The stores asked by the last load that finished. */
  const [settledKey, setSettledKey] = useState<string | null>(null);
  const statesRef = useRef<StoreState[]>([]);
  const busyRef = useRef(false);
  /** Bumped by every new first page so a request still in flight is dropped. */
  const generationRef = useRef(0);
  /** True from a pull to refresh until its products arrive, also while the store list reloads. */
  const refreshRef = useRef(false);
  /** The store selection the pending refresh started with. */
  const refreshSelectionRef = useRef<string | null>(null);
  /** The store selection that the list and its paging belong to. */
  const loadedSelectionRef = useRef('');

  const selection = JSON.stringify([...selectedStores].sort());

  // A string, so a new but equal list does not start a new load. `null` while the store list is unknown.
  const targetsKey =
    selectedStores.length > 0
      ? selection
      : storesLoading
        ? null
        : JSON.stringify([...stores].sort());

  useEffect(() => {
    const generation = ++generationRef.current;
    busyRef.current = true;
    setLoading(true);
    // A filter picked while a refresh is pending is a new list, not part of the refresh.
    if (refreshRef.current) {
      refreshSelectionRef.current ??= selection;
      if (refreshSelectionRef.current !== selection) refreshRef.current = false;
    }
    // A pull to refresh keeps the list on screen; a new filter must not show the old stores.
    if (!refreshRef.current) {
      statesRef.current = [];
      setHasMore(false);
      setProducts([]);
    }

    if (targetsKey === null) return;
    const wanted = JSON.parse(targetsKey) as string[];
    // With no store list, ask for everything rather than show nothing.
    const targets: (string | null)[] = wanted.length > 0 ? wanted : [null];

    void (async () => {
      const batch = await fetchBatch(targets.map(store => ({ store, cursor: null, done: false })));
      if (generation !== generationRef.current) return;
      busyRef.current = false;
      // A refresh that gets no answer leaves the list and its paging as they were,
      // unless it also cleared the filter: then they belong to other stores.
      const keep = refreshRef.current && batch.noAnswer && loadedSelectionRef.current === selection;
      if (!keep) {
        loadedSelectionRef.current = selection;
        statesRef.current = batch.next;
        setProducts(appendSpread([], batch.products));
        setHasMore(batch.hasMore);
      }
      refreshRef.current = false;
      setFailed(batch.failed);
      setSettledKey(targetsKey);
      setLoading(false);
      setRefreshing(false);
    })();
  }, [targetsKey, reloadKey]); // eslint-disable-line react-hooks/exhaustive-deps -- targetsKey covers the selection

  const loadMore = useCallback(async () => {
    if (busyRef.current || !hasMore) return;
    const generation = generationRef.current;
    busyRef.current = true;
    const batch = await fetchBatch(statesRef.current);
    if (generation !== generationRef.current) return;
    statesRef.current = batch.next;
    busyRef.current = false;
    setProducts(prev => appendSpread(prev, batch.products));
    setHasMore(batch.hasMore);
  }, [hasMore]);

  const refresh = useCallback(() => {
    refreshRef.current = true;
    refreshSelectionRef.current = null;
    setRefreshing(true);
    setReloadKey(k => k + 1);
    // Also the way back when the store list failed to load.
    if (stores.length === 0) void refetchStores();
  }, [stores.length, refetchStores]);

  return {
    products,
    // Also true right after a new filter, before its load starts, so no empty state flashes.
    loading: loading || settledKey !== targetsKey,
    /** A store request of the last first page failed. With an empty list, this is why it is empty. */
    failed,
    refreshing,
    hasMore,
    loadMore,
    refresh,
  };
};
