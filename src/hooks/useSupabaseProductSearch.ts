import { useState, useEffect, useRef, useCallback } from 'react';
import { Product } from '../types';
import { supabase } from '../lib/supabase';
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

type Cursor = { rank: number; id: number };

/**
 * Ranked, filtered, paged product search (`search_catalog`) plus the counts for the filter chips
 * (`search_catalog_facets`). An empty query with at least one filter browses with the filters.
 */
export function useSupabaseProductSearch(searchQuery: string, filters: SearchFilters = EMPTY_FILTERS) {
  const [data, setData] = useState<Product[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [facets, setFacets] = useState<SearchFacets>(EMPTY_FACETS);
  const requestIdRef = useRef(0);
  const cursorRef = useRef<Cursor | null>(null);
  const argsRef = useRef<ReturnType<typeof buildFilterArgs> | null>(null);
  const moreBusyRef = useRef(false);

  const trimmed = searchQuery.trim();
  const active = trimmed !== '' || hasActiveFilters(filters);
  // A stable key, so a new but equal filters object does not start a new search.
  const filterKey = JSON.stringify(filters);

  useEffect(() => {
    // Any change to the query or filters invalidates what is in flight, before the debounce starts.
    const myId = ++requestIdRef.current;
    moreBusyRef.current = false;
    cursorRef.current = null;
    setLoadingMore(false);
    setError(null);

    if (!active) {
      argsRef.current = null;
      setData([]);
      setHasMore(false);
      setLoading(false);
    } else {
      setLoading(true);
    }

    const handle = setTimeout(() => {
      const args = buildFilterArgs(trimmed, JSON.parse(filterKey) as SearchFilters);
      argsRef.current = active ? args : null;

      // Chip counts load even with no query and no filters, so the first filter can be picked from discovery.
      // They are a side feature: a failure leaves the chips empty and never hides results.
      void (async () => {
        try {
          const { data: facetRows, error: facetError } = await supabase.rpc('search_catalog_facets', args);
          if (facetError) throw facetError;
          if (myId === requestIdRef.current) setFacets(parseFacets(facetRows));
        } catch (e) {
          console.error('search_catalog_facets RPC failed:', e);
          if (myId === requestIdRef.current) setFacets(EMPTY_FACETS);
        }
      })();

      if (!active) return;

      void (async () => {
        try {
          const { data: rows, error: rpcError } = await supabase.rpc('search_catalog', {
            ...args,
            page_size: SEARCH_PAGE_SIZE,
          });
          if (myId !== requestIdRef.current) return;
          if (rpcError) throw rpcError;

          const list = (rows as ProductRow[] | null) ?? [];
          const last = list[list.length - 1];
          cursorRef.current =
            last && last.rank != null && last.id != null ? { rank: Number(last.rank), id: Number(last.id) } : null;

          setData(list.map(normalizeProduct).filter((p): p is Product => p !== null));
          setHasMore(list.length === SEARCH_PAGE_SIZE && cursorRef.current !== null);
        } catch (e) {
          if (myId !== requestIdRef.current) return;
          setData([]);
          setHasMore(false);
          setError(e instanceof Error ? e : new Error(String(e)));
          console.error('search_catalog RPC failed:', e);
        } finally {
          if (myId === requestIdRef.current) {
            setLoading(false);
          }
        }
      })();
    }, DEBOUNCE_MS);

    return () => clearTimeout(handle);
  }, [trimmed, filterKey, active]);

  /** Appends the next page of the current search. Ignored while a page loads or when there is none. */
  const loadMore = useCallback(async () => {
    const cursor = cursorRef.current;
    const args = argsRef.current;
    if (!hasMore || loading || moreBusyRef.current || !cursor || !args) return;
    const myId = requestIdRef.current;
    moreBusyRef.current = true;
    setLoadingMore(true);
    try {
      const { data: rows, error: rpcError } = await supabase.rpc('search_catalog', {
        ...args,
        page_size: SEARCH_PAGE_SIZE,
        cursor_rank: cursor.rank,
        cursor_id: cursor.id,
      });
      if (myId !== requestIdRef.current) return;
      if (rpcError) throw rpcError;

      const list = (rows as ProductRow[] | null) ?? [];
      const last = list[list.length - 1];
      cursorRef.current =
        last && last.rank != null && last.id != null ? { rank: Number(last.rank), id: Number(last.id) } : null;
      const products = list.map(normalizeProduct).filter((p): p is Product => p !== null);
      setData(prev => [...prev, ...products]);
      setHasMore(list.length === SEARCH_PAGE_SIZE && cursorRef.current !== null);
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

  return { data, loading, loadingMore, hasMore, loadMore, error, facets, active };
}
