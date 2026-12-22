/** The three Home tabs and the filters each one starts with. */
import type { SearchFilters } from './searchFilters';

export type HomeTab = 'new' | 'shops' | 'sale';

export const HOME_TABS: { key: HomeTab; label: string }[] = [
  { key: 'new', label: 'New in' },
  { key: 'shops', label: 'Your shops' },
  { key: 'sale', label: 'On sale' },
];

/** `profile` holds the shopping profile and the followed stores. */
export function tabFilters(tab: HomeTab, profile: SearchFilters): SearchFilters {
  if (tab === 'shops') return profile;
  return { ...profile, stores: [], onSale: tab === 'sale' };
}

export function searchPlaceholder(tab: HomeTab): string {
  return tab === 'shops' ? 'Search your shops' : 'Search all stores';
}
