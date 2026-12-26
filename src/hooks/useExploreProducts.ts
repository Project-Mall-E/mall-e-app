import { useState, useEffect, useRef, useCallback } from 'react';
import { Product } from '../types';
import { appendSpread, FeedPage, fetchStoreBatch, firstPage } from '../lib/storeFeed';
import { buildFilterArgs, EMPTY_FILTERS } from '../utils/searchFilters';

/** Rows asked from each store per request. */
export const EXPLORE_STORE_PAGE_SIZE = 20;

const { q: _q, stores: _stores, ...BROWSE_FILTERS } = buildFilterArgs('', EMPTY_FILTERS);

const fetchBatch = (page: FeedPage) => fetchStoreBatch(page, BROWSE_FILTERS, EXPLORE_STORE_PAGE_SIZE);

/**
 * The Explore feed: products of each selected store (every store when none is selected), different ones
 * on each load. Each store has its own rows, so a store with no recent products is still in the feed.
 */
export const useExploreProducts = (selectedStores: string[]) => {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [failed, setFailed] = useState(false);
  /** The store selection of the last load that finished. */
  const [settledKey, setSettledKey] = useState<string | null>(null);
  /** The next page, or `null` when there is none. */
  const nextRef = useRef<FeedPage | null>(null);
  const busyRef = useRef(false);
  /** Bumped by every new first page so a request still in flight is dropped. */
  const generationRef = useRef(0);
  /** True from a pull to refresh until its products arrive. */
  const refreshRef = useRef(false);
  /** The store selection the pending refresh started with. */
  const refreshSelectionRef = useRef<string | null>(null);
  /** The store selection that the list and its paging belong to. */
  const loadedSelectionRef = useRef('');

  const selection = JSON.stringify([...selectedStores].sort());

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
      nextRef.current = null;
      setHasMore(false);
      setProducts([]);
    }

    void (async () => {
      let batch: Awaited<ReturnType<typeof fetchBatch>> | null = null;
      try {
        batch = await fetchBatch(firstPage(JSON.parse(selection) as string[]));
      } catch (e) {
        console.error('Error loading Explore:', e);
      }
      if (generation !== generationRef.current) return;
      busyRef.current = false;
      // A failed refresh leaves the list and its paging as they were,
      // unless it also cleared the filter: then they belong to other stores.
      const keep = refreshRef.current && !batch && loadedSelectionRef.current === selection;
      if (!keep) {
        loadedSelectionRef.current = selection;
        nextRef.current = batch?.next ?? null;
        setProducts(appendSpread([], batch?.products ?? []));
        setHasMore(nextRef.current !== null);
      }
      refreshRef.current = false;
      setFailed(!batch);
      setSettledKey(selection);
      setLoading(false);
      setRefreshing(false);
    })();
  }, [selection, reloadKey]);

  const loadMore = useCallback(async () => {
    const page = nextRef.current;
    if (busyRef.current || !hasMore || !page) return;
    const generation = generationRef.current;
    busyRef.current = true;
    try {
      const batch = await fetchBatch(page);
      if (generation !== generationRef.current) return;
      nextRef.current = batch.next;
      setProducts(prev => appendSpread(prev, batch.products));
      setHasMore(batch.next !== null);
    } catch (e) {
      if (generation !== generationRef.current) return;
      console.error('Error loading the next Explore page:', e);
      // Keep what is on screen; a refresh starts again.
      setHasMore(false);
    }
    busyRef.current = false;
  }, [hasMore]);

  const refresh = useCallback(() => {
    refreshRef.current = true;
    refreshSelectionRef.current = null;
    setRefreshing(true);
    setReloadKey(k => k + 1);
  }, []);

  return {
    products,
    // Also true right after a new filter, before its load starts, so no empty state flashes.
    loading: loading || settledKey !== selection,
    /** The request for the last first page failed. With an empty list, this is why it is empty. */
    failed,
    refreshing,
    hasMore,
    loadMore,
    refresh,
  };
};
