import { useState, useEffect, useRef, useCallback } from 'react';
import { Product } from '../types';
import { supabase } from '../lib/supabase';
import { appendSpread, cursorAfter, Cursor, fetchStoreBatch, startStores, StoreState } from '../lib/storeFeed';
import { useStores } from './useStores';
import { normalizeProduct, ProductRow } from '../utils/normalizeProduct';
import {
  SearchFilters,
  SearchFacets,
  EMPTY_FILTERS,
  EMPTY_FACETS,
  SEARCH_PAGE_SIZE,
  buildFilterArgs,
  hasActiveFilters,
  parseFacets,
} from '../utils/searchFilters';

const DEBOUNCE_MS = 300;

/** Fewest rows asked from one store when several are mixed. */
const MIN_STORE_PAGE_SIZE = 20;

/** Where the list is: in one ranked result, or in each store's own list. */
type Paging = { cursor: Cursor } | { stores: StoreState[] };

/** A single store gets a full page; several share one, but none drops below the minimum. */
const storePageSize = (states: StoreState[]) =>
  Math.max(MIN_STORE_PAGE_SIZE, Math.ceil(SEARCH_PAGE_SIZE / states.length));

export type SearchOptions = {
  /** Browse even with no query and no filters (Home shows the whole catalogue, not nothing). */
  browseAll?: boolean;
  /**
   * With no search text, ask each store (every store when none is filtered) for its own newest
   * products and mix them. A search with text stays one request, best matches first.
   */
  mixStores?: boolean;
  /** False turns the search off: no product request, no results. Default true. */
  enabled?: boolean;
  /** False asks for no filter counts, for a screen that shows none right now. Default true. */
  withCounts?: boolean;
};

async function fetchCounts(args: ReturnType<typeof buildFilterArgs>): Promise<SearchFacets> {
  const { data, error } = await supabase.rpc('search_catalog_facets', args);
  if (error) throw error;
  return parseFacets(data);
}

/**
 * Ranked, filtered, paged product search (`search_catalog`) plus the counts for the filter chips
 * (`search_catalog_facets`, asked once for each query and filters). An empty query with at least one filter browses with the filters.
 */
export function useSupabaseProductSearch(
  searchQuery: string,
  filters: SearchFilters = EMPTY_FILTERS,
  options: SearchOptions = {}
) {
  const { browseAll = false, mixStores = false, enabled = true, withCounts = true } = options;
  const [data, setData] = useState<Product[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  /** The search a pull to refresh (or retry) started on, until its request goes out. */
  const refreshRef = useRef<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  /** The last answer to a counts request, and which request it answers. */
  const [counts, setCounts] = useState({ key: '', facets: EMPTY_FACETS, failed: false });
  const [countsAttempt, setCountsAttempt] = useState(0);
  const countsCacheRef = useRef(new Map<string, Promise<SearchFacets>>());
  /** The text of the last search that went out. Only a new text waits for the typing to stop. */
  const sentTextRef = useRef('');
  const requestIdRef = useRef(0);
  const pagingRef = useRef<Paging | null>(null);
  const argsRef = useRef<ReturnType<typeof buildFilterArgs> | null>(null);
  const moreBusyRef = useRef(false);

  const trimmed = searchQuery.trim();
  const active = enabled && (browseAll || trimmed !== '' || hasActiveFilters(filters));
  // A stable key, so a new but equal filters object does not start a new search.
  const filterKey = JSON.stringify(filters);
  const searchKey = JSON.stringify([trimmed, filterKey]);

  const mixing = mixStores && trimmed === '';
  const { stores: allStores, loading: storesLoading, refetch: refetchStores } = useStores(mixStores);
  // The stores to ask one by one, as a string so an equal list does not start a new search.
  // `null` while the store list is still needed, '' when this is not a mixed feed.
  const targetsKey = !mixing
    ? ''
    : filters.stores.length > 0
      ? JSON.stringify([...filters.stores].sort())
      : storesLoading
        ? null
        : JSON.stringify([...allStores].sort());

  useEffect(() => {
    // Any change to the query or filters invalidates what is in flight, before the debounce starts.
    const myId = ++requestIdRef.current;
    const isRefresh = refreshRef.current === searchKey;
    const waiting = targetsKey === null;
    // While the store list reloads, the refresh is still to be done.
    if (!waiting) refreshRef.current = null;
    moreBusyRef.current = false;
    pagingRef.current = null;
    setLoadingMore(false);
    setError(null);

    if (!active) {
      argsRef.current = null;
      setData([]);
      setHasMore(false);
      setLoading(false);
      setRefreshing(false);
    } else if (isRefresh) {
      // A pull to refresh keeps the list on screen and shows the pull spinner instead of skeletons.
      setRefreshing(true);
    } else {
      setRefreshing(false);
      setLoading(true);
    }

    const handle = setTimeout(() => {
      sentTextRef.current = trimmed;
      const args = buildFilterArgs(trimmed, JSON.parse(filterKey) as SearchFilters);
      argsRef.current = active ? args : null;

      if (!active || targetsKey === null) return;

      void (async () => {
        try {
          if (targetsKey) {
            const targets = startStores(JSON.parse(targetsKey) as string[]);
            const batch = await fetchStoreBatch(targets, args, storePageSize(targets));
            if (myId !== requestIdRef.current) return;
            const products = appendSpread([], batch.products);
            // With nothing to show, a failed store is why: offer a retry, not "no products".
            if (batch.failed && products.length === 0) throw batch.error;
            pagingRef.current = { stores: batch.next };
            setData(products);
            setHasMore(batch.hasMore);
            return;
          }

          const { data: rows, error: rpcError } = await supabase.rpc('search_catalog', {
            ...args,
            page_size: SEARCH_PAGE_SIZE,
          });
          if (myId !== requestIdRef.current) return;
          if (rpcError) throw rpcError;

          const list = (rows as ProductRow[] | null) ?? [];
          const cursor = cursorAfter(list);
          pagingRef.current = cursor ? { cursor } : null;
          setData(list.map(normalizeProduct).filter((p): p is Product => p !== null));
          setHasMore(list.length === SEARCH_PAGE_SIZE && cursor !== null);
        } catch (e) {
          if (myId !== requestIdRef.current) return;
          setData([]);
          setHasMore(false);
          setError(e instanceof Error ? e : new Error(String(e)));
          console.error('search_catalog RPC failed:', e);
        } finally {
          if (myId === requestIdRef.current) {
            setLoading(false);
            setRefreshing(false);
          }
        }
      })();
    }, trimmed === sentTextRef.current ? 0 : DEBOUNCE_MS);

    return () => clearTimeout(handle);
  }, [trimmed, filterKey, active, targetsKey, reloadKey]); // eslint-disable-line react-hooks/exhaustive-deps -- searchKey is trimmed and filterKey

  const countsKey = JSON.stringify([searchKey, reloadKey, countsAttempt]);

  // The counts have their own effect, so the store list arriving does not ask for them again.
  // They are a side feature: a failure never hides results.
  useEffect(() => {
    if (!withCounts) return;
    let current = true;
    const handle = setTimeout(() => {
      sentTextRef.current = trimmed;
      const cache = countsCacheRef.current;
      let request = cache.get(searchKey);
      if (!request) {
        // An error from the last try must not show while this one loads.
        setCounts(last => (last.failed ? { key: '', facets: EMPTY_FACETS, failed: false } : last));
        request = fetchCounts(buildFilterArgs(trimmed, JSON.parse(filterKey) as SearchFilters));
        cache.set(searchKey, request);
      }
      request.then(
        facets => {
          if (current) setCounts({ key: countsKey, facets, failed: false });
        },
        e => {
          // Forgotten, so the next look at these filters asks again.
          if (cache.get(searchKey) === request) cache.delete(searchKey);
          console.error('search_catalog_facets RPC failed:', e);
          if (current) setCounts({ key: countsKey, facets: EMPTY_FACETS, failed: true });
        }
      );
    }, trimmed === sentTextRef.current ? 0 : DEBOUNCE_MS);

    return () => {
      current = false;
      clearTimeout(handle);
    };
  }, [withCounts, countsKey]); // eslint-disable-line react-hooks/exhaustive-deps -- countsKey is trimmed, filterKey and the attempts

  const retryCounts = useCallback(() => setCountsAttempt(n => n + 1), []);

  /** Runs the search again, also the store list if that is what failed to load. */
  const reload = useCallback(() => {
    countsCacheRef.current.clear();
    setReloadKey(k => k + 1);
    if (mixStores) void refetchStores();
  }, [mixStores, refetchStores]);

  /** Pull to refresh: runs the search again and keeps the list on screen meanwhile. */
  const refresh = useCallback(() => {
    refreshRef.current = searchKey;
    reload();
  }, [searchKey, reload]);

  /** Retry after an error: runs the search again with the loading skeleton. */
  const retry = reload;

  /** Appends the next page of the current search. Ignored while a page loads or when there is none. */
  const loadMore = useCallback(async () => {
    const paging = pagingRef.current;
    const args = argsRef.current;
    if (!hasMore || loading || moreBusyRef.current || !paging || !args) return;
    const myId = requestIdRef.current;
    moreBusyRef.current = true;
    setLoadingMore(true);
    try {
      if ('stores' in paging) {
        const batch = await fetchStoreBatch(paging.stores, args, storePageSize(paging.stores));
        if (myId !== requestIdRef.current) return;
        pagingRef.current = { stores: batch.next };
        setData(prev => appendSpread(prev, batch.products));
        setHasMore(batch.hasMore);
        return;
      }

      const { data: rows, error: rpcError } = await supabase.rpc('search_catalog', {
        ...args,
        page_size: SEARCH_PAGE_SIZE,
        cursor_rank: paging.cursor.rank,
        cursor_id: paging.cursor.id,
      });
      if (myId !== requestIdRef.current) return;
      if (rpcError) throw rpcError;

      const list = (rows as ProductRow[] | null) ?? [];
      const cursor = cursorAfter(list);
      pagingRef.current = cursor ? { cursor } : null;
      const products = list.map(normalizeProduct).filter((p): p is Product => p !== null);
      setData(prev => [...prev, ...products]);
      setHasMore(list.length === SEARCH_PAGE_SIZE && cursor !== null);
    } catch (e) {
      if (myId !== requestIdRef.current) return;
      // Keep what is on screen; stop asking for more until the search changes.
      console.error('search_catalog page failed:', e);
      setHasMore(false);
    } finally {
      if (myId === requestIdRef.current) {
        moreBusyRef.current = false;
        setLoadingMore(false);
      }
    }
  }, [hasMore, loading]);

  return {
    data,
    loading,
    refreshing,
    refresh,
    retry,
    loadingMore,
    hasMore,
    loadMore,
    error,
    facets: counts.facets,
    facetsLoading: withCounts && counts.key !== countsKey,
    facetsError: counts.key === countsKey && counts.failed,
    retryFacets: retryCounts,
    active,
  };
}
