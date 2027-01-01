import { useCallback, useEffect, useRef, useState } from 'react';
import { reportError } from '../lib/errorReporting';
import { supabase } from '../lib/supabase';
import { buildFilterArgs, EMPTY_FILTERS, parseFacets, type FacetOption } from '../utils/searchFilters';

/** Used when the facet call fails, so gender can still be changed. Same values the facets return today. */
export const FALLBACK_GENDERS: FacetOption[] = [
  { value: 'mens', count: 0 },
  { value: 'womens', count: 0 },
];

/**
 * Gender and category choices from `search_catalog_facets` (no query, no filters).
 * Read when `enabled` is on, and kept after it worked; `retry` reads again.
 */
export function useCatalogFacets(enabled = true) {
  const [genders, setGenders] = useState<FacetOption[]>(FALLBACK_GENDERS);
  const [categories, setCategories] = useState<FacetOption[]>([]);
  const [loading, setLoading] = useState(enabled);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const loadedAttempt = useRef(-1);

  useEffect(() => {
    if (!enabled || loadedAttempt.current === attempt) return;
    let cancelled = false;
    setLoading(true);
    setFailed(false);
    (async () => {
      try {
        const { data, error } = await supabase.rpc('search_catalog_facets', buildFilterArgs('', EMPTY_FILTERS));
        if (error) throw error;
        const facets = parseFacets(data);
        if (cancelled) return;
        if (facets.gender.length > 0) setGenders(facets.gender);
        setCategories(facets.category);
        loadedAttempt.current = attempt;
      } catch (e) {
        reportError('search_catalog_facets RPC failed', e);
        if (!cancelled) setFailed(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { genders, categories, loading, failed, retry };
}
