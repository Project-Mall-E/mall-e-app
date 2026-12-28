import { useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { SavedSize } from '../types';
import { knownSections, savedSizesFor } from '../utils/sizeProfile';

/** The saved sizes of the shopping profile that apply to a product with these tags. */
export function useSavedSizes(tags: string[]): SavedSize[] {
  const { profile } = useAuth();
  return useMemo(
    () => savedSizesFor(profile?.size_preferences ?? null, knownSections(profile?.shopping_for), tags),
    [profile, tags],
  );
}
