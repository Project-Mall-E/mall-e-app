import { useCallback, useEffect, useMemo, useState } from 'react';
import { useShoppingProfile } from './useShoppingProfile';
import type { SearchFilters } from '../utils/searchFilters';
import { fitSizeFilters } from '../utils/sizeFilters';

/** Order-free key, so the same stores in another order count as the same filters. */
export function filtersKey(f: SearchFilters): string {
  return JSON.stringify({
    ...f,
    stores: [...f.stores].sort(),
    colours: [...f.colours].sort(),
    sizes: [...f.sizes].sort(),
    sizeRanges: [...f.sizeRanges].sort(),
    kidsSections: [...f.kidsSections].sort(),
  });
}

/**
 * The filters a screen starts with (the shopping profile and the followed stores) plus the changes
 * the user makes on top. Changes live in memory for the session and never write to the profile.
 * `reset()` drops the changes. Without changes the filters follow the profile.
 * `toBase` narrows or widens the profile filters for one view; keep its identity stable.
 */
export function useProfileFilters(toBase?: (profile: SearchFilters) => SearchFilters) {
  const { toSearchFilters } = useShoppingProfile();
  const defaults = useMemo(
    () => (toBase ? toBase(toSearchFilters()) : toSearchFilters()),
    [toSearchFilters, toBase]
  );
  const [changed, setChanged] = useState<SearchFilters | null>(null);

  const filters = changed ?? defaults;
  const isModified = changed !== null && filtersKey(changed) !== filtersKey(defaults);

  // The profile or the followed stores can change until they match an earlier change. Drop it then, so the filters follow them again.
  useEffect(() => {
    if (changed !== null && filtersKey(changed) === filtersKey(defaults)) setChanged(null);
  }, [changed, defaults]);

  // Changes that land back on the defaults are dropped, so the filters keep following the profile and the followed stores.
  const setFilters = useCallback(
    (next: SearchFilters) => {
      const fitted = fitSizeFilters(next);
      setChanged(filtersKey(fitted) === filtersKey(defaults) ? null : fitted);
    },
    [defaults]
  );
  const reset = useCallback(() => setChanged(null), []);

  return { filters, defaults, isModified, setFilters, reset };
}
