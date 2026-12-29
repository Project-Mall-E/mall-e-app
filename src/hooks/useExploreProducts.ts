import { useState, useEffect, useRef, useCallback } from 'react';
import { Product } from '../types';
import { appendSpread, FeedPage, fetchStoreBatch, firstPage } from '../lib/storeFeed';
import { buildFilterArgs, EMPTY_FILTERS } from '../utils/searchFilters';
import type { ProfileFit } from '../utils/profileFit';
import { reportError } from '../lib/errorReporting';

/** Rows asked from each store per request. */
export const EXPLORE_STORE_PAGE_SIZE = 20;

/** Explore is for discovery: the profile's sections and sizes apply, not its category or price. */
const browseFilters = (fit: ProfileFit | null) => {
  const { q: _q, stores: _stores, ...filters } = buildFilterArgs('', {
    ...EMPTY_FILTERS,
    gender: fit?.gender ?? null,
    fit,
  });
  return filters;
};

const fetchBatch = (page: FeedPage, filters: ReturnType<typeof browseFilters>) =>
  fetchStoreBatch(page, filters, EXPLORE_STORE_PAGE_SIZE);

/**
 * The Explore feed: products of each selected store (every store when none is selected), different ones
 * on each load. Each store has its own rows, so a store with no recent products is still in the feed.
 */
export const useExploreProducts = (selectedStores: string[], fit: ProfileFit | null = null) => {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [failed, setFailed] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreFailed, setMoreFailed] = useState(false);
  /** The last next page failed: the end of the list does not ask for it again, only a retry does. */
  const moreFailedRef = useRef(false);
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

  // The stores and the profile arguments of the list, as a string so equal ones do not load again.
  const selection = JSON.stringify([[...selectedStores].sort(), browseFilters(fit)]);

  useEffect(() => {
    const generation = ++generationRef.current;
    busyRef.current = true;
    setLoading(true);
    setLoadingMore(false);
    setMoreFailed(false);
    // A filter picked while a refresh is pending is a new list, not part of the refresh.
    if (refreshRef.current) {
      refreshSelectionRef.current ??= selection;
      if (refreshSelectionRef.current !== selection) refreshRef.current = false;
    }
    // A pull to refresh keeps the list on screen; a new filter must not show the old stores.
    if (!refreshRef.current) {
      moreFailedRef.current = false;
      nextRef.current = null;
      setHasMore(false);
      setProducts([]);
    }

    void (async () => {
      let batch: Awaited<ReturnType<typeof fetchBatch>> | null = null;
      try {
        const [stores, filters] = JSON.parse(selection) as [string[], ReturnType<typeof browseFilters>];
        batch = await fetchBatch(firstPage(stores), filters);
      } catch (e) {
        reportError('Error loading Explore', e);
      }
      if (generation !== generationRef.current) return;
      busyRef.current = false;
      // A failed refresh leaves the list and its paging as they were,
      // unless it also cleared the filter: then they belong to other stores.
      const keep = refreshRef.current && !batch && loadedSelectionRef.current === selection;
      // A list that stays also keeps the page it could not load, so its message comes back.
      if (keep) setMoreFailed(moreFailedRef.current);
      else moreFailedRef.current = false;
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

  const fetchNext = useCallback(async () => {
    const page = nextRef.current;
    if (busyRef.current || !hasMore || !page) return;
    const generation = generationRef.current;
    busyRef.current = true;
    setLoadingMore(true);
    try {
      const [, filters] = JSON.parse(loadedSelectionRef.current) as [string[], ReturnType<typeof browseFilters>];
      const batch = await fetchBatch(page, filters);
      if (generation !== generationRef.current) return;
      nextRef.current = batch.next;
      setProducts(prev => appendSpread(prev, batch.products));
      setHasMore(batch.next !== null);
      moreFailedRef.current = false;
      setMoreFailed(false);
    } catch (e) {
      if (generation !== generationRef.current) return;
      reportError('Error loading the next Explore page', e);
      moreFailedRef.current = true;
      setMoreFailed(true);
    }
    busyRef.current = false;
    setLoadingMore(false);
  }, [hasMore]);

  /** Appends the next page. After a failed one it does nothing: see `retryMore`. */
  const loadMore = useCallback(async () => {
    if (!moreFailedRef.current) await fetchNext();
  }, [fetchNext]);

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
    /** The server has more products, whether or not the last request for them worked. */
    hasMore,
    loadMore,
    loadingMore,
    /** The request for the next page failed. The products on screen stay. */
    moreFailed,
    /** Asks for the page that failed again. */
    retryMore: fetchNext,
    refresh,
  };
};
