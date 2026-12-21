import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { buildFilterArgs, EMPTY_FILTERS, parseFacets, type FacetOption } from '../utils/searchFilters';

/** Used when the facet call fails, so the user can still finish the flow. Same values the facets return today. */
export const FALLBACK_GENDERS: FacetOption[] = [
  { value: 'mens', count: 0 },
  { value: 'womens', count: 0 },
];

/** Gender and category choices from `search_catalog_facets` (no query, no filters). */
export function useOnboardingFacets() {
  const [genders, setGenders] = useState<FacetOption[]>(FALLBACK_GENDERS);
  const [categories, setCategories] = useState<FacetOption[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data, error } = await supabase.rpc('search_catalog_facets', buildFilterArgs('', EMPTY_FILTERS));
        if (error) throw error;
        const facets = parseFacets(data);
        if (cancelled) return;
        if (facets.gender.length > 0) setGenders(facets.gender);
        setCategories(facets.category);
      } catch (e) {
        console.error('search_catalog_facets RPC failed:', e);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return { genders, categories };
}
