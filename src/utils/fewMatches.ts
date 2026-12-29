import type { Product } from '../types';
import type { SearchFilters } from './searchFilters';
import { hasSizeFilter } from './sizeFilters';
import { fitHasSizes } from './profileFit';

/** Half of a first screen of 40. With fewer known matches than this, the feed says so. */
export const FEW_MATCHES = 20;

export function usesSavedSizes(f: SearchFilters): boolean {
  return f.fit !== null && !f.fit.allSizes && fitHasSizes(f.fit) && !hasSizeFilter(f);
}

/**
 * The number of loaded products that are known to come in the saved sizes, when that is few; else null.
 * The database gives known matches first, so a small number is all of them in the first page.
 */
export function fewMatches(filters: SearchFilters, products: Product[]): number | null {
  if (!usesSavedSizes(filters) || products.length === 0) return null;
  const known = products.filter(p => !p.match_level).length;
  return known < FEW_MATCHES ? known : null;
}

export function fewMatchesText(known: number): string {
  if (known === 0) return 'No products are known to come in your sizes. These have no size information.';
  return `Only ${known} ${known === 1 ? 'product is' : 'products are'} known to come in your sizes.`;
}
