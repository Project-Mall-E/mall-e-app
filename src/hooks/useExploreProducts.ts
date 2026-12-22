import { useState, useEffect, useRef, useCallback } from 'react';
import { Product } from '../types';
import { appendSpread, fetchStoreBatch, startStores, StoreState } from '../lib/storeFeed';
import { useStores } from './useStores';
import { buildFilterArgs, EMPTY_FILTERS } from '../utils/searchFilters';

/** Rows asked from each store per request. */
export const EXPLORE_STORE_PAGE_SIZE = 20;

const BROWSE_ARGS = buildFilterArgs('', EMPTY_FILTERS);

const fetchBatch = (states: StoreState[]) => fetchStoreBatch(states, BROWSE_ARGS, EXPLORE_STORE_PAGE_SIZE);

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
    void (async () => {
      const batch = await fetchBatch(startStores(wanted));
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
