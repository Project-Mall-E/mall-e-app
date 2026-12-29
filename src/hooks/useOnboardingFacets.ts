import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { buildFilterArgs, EMPTY_FILTERS, parseFacets, type FacetOption } from '../utils/searchFilters';

/** Category choices from `search_catalog_facets` (no query, no filters). */
export function useOnboardingFacets() {
  const [attempt, setAttempt] = useState(0);
  const [read, setRead] = useState({ attempt: -1, failed: false, categories: [] as FacetOption[] });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      let categories: FacetOption[] = [];
      let failed = false;
      try {
        const { data, error } = await supabase.rpc('search_catalog_facets', buildFilterArgs('', EMPTY_FILTERS));
        if (error) throw error;
        categories = parseFacets(data).category;
      } catch (e) {
        console.warn('search_catalog_facets RPC failed:', e);
        failed = true;
      }
      if (!cancelled) setRead({ attempt, failed, categories });
    })();
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const loading = read.attempt !== attempt;
  return { categories: read.categories, loading, failed: !loading && read.failed, retry };
}
