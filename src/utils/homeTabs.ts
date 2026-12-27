/** The three Home tabs and the filters each one starts with. */
import type { SearchFilters } from './searchFilters';

export type HomeTab = 'new' | 'shops' | 'sale';

export const HOME_TABS: { key: HomeTab; label: string }[] = [
  { key: 'new', label: 'New in' },
  { key: 'shops', label: 'Your shops' },
  { key: 'sale', label: 'On sale' },
];

/** "New in" picks at random from this many of each store's newest products. */
export const NEW_IN_POOL = 200;

/** `profile` holds the shopping profile and the followed stores. */
export function tabFilters(tab: HomeTab, profile: SearchFilters): SearchFilters {
  if (tab === 'sale') return { ...profile, stores: [], onSale: true };
  return tab === 'new' ? { ...profile, onSale: false } : profile;
}

/** True when the selected stores are all followed ones, so the results are from the user's own shops. */
export function onlyFollowedStores(stores: string[], followed: string[]): boolean {
  return stores.length > 0 && stores.every(s => followed.includes(s));
}

export function searchPlaceholder(tab: HomeTab, followedOnly: boolean): string {
  return tab === 'shops' || (tab === 'new' && followedOnly) ? 'Search your shops' : 'Search all stores';
}
