import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { buildFilterArgs, EMPTY_FILTERS, parseFacets, type FacetOption } from '../utils/searchFilters';
import { reportError } from '../lib/errorReporting';

/** Used when the facet call fails, so gender can still be changed. Same values the facets return today. */
export const FALLBACK_GENDERS: FacetOption[] = [
  { value: 'mens', count: 0 },
  { value: 'womens', count: 0 },
];

/** Gender and category choices from `search_catalog_facets` (no query, no filters). Loads when `enabled` turns on. */
export function useProfileFacets(enabled: boolean) {
  const [genders, setGenders] = useState<FacetOption[]>(FALLBACK_GENDERS);
  const [categories, setCategories] = useState<FacetOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!enabled || (loaded && attempt === 0)) return;
    let cancelled = false;
    setLoading(true);
    setError(false);
    (async () => {
      try {
        const { data, error: err } = await supabase.rpc('search_catalog_facets', buildFilterArgs('', EMPTY_FILTERS));
        if (err) throw err;
        const facets = parseFacets(data);
        if (cancelled) return;
        if (facets.gender.length > 0) setGenders(facets.gender);
        setCategories(facets.category);
        setLoaded(true);
        setAttempt(0);
      } catch (e) {
        reportError('search_catalog_facets RPC failed', e);
        if (!cancelled) setError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled, attempt, loaded]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { genders, categories, loading, error, retry };
}
