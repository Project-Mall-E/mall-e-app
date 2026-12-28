import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { buildFilterArgs, EMPTY_FILTERS, parseFacets, type FacetOption } from '../utils/searchFilters';

/** Category choices from `search_catalog_facets` (no query, no filters). */
export function useOnboardingFacets() {
  const [categories, setCategories] = useState<FacetOption[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data, error } = await supabase.rpc('search_catalog_facets', buildFilterArgs('', EMPTY_FILTERS));
        if (error) throw error;
        const facets = parseFacets(data);
        if (cancelled) return;
        setCategories(facets.category);
      } catch (e) {
        console.error('search_catalog_facets RPC failed:', e);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return { categories };
}
