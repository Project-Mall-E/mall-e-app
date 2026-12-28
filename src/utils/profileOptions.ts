import { formatFacetValue, PRICE_BANDS } from './searchFilters';
import { SECTION_LABELS, sizesLabel } from './sizeProfile';
import type { ShoppingProfileValues } from '../hooks/useShoppingProfile';

export const genderLabel = formatFacetValue;

/** Index of the price band that matches the range exactly, or -1. */
export function priceBandIndex(min: number | null, max: number | null): number {
  return PRICE_BANDS.findIndex((b) => b.min === min && b.max === max);
}

export function priceLabel(min: number | null, max: number | null): string {
  if (min === null && max === null) return 'Any price';
  const i = priceBandIndex(min, max);
  if (i >= 0) return PRICE_BANDS[i].label;
  if (min === null) return `Under $${max}`;
  if (max === null) return `$${min} and up`;
  return `$${min} to $${max}`;
}

export function categoriesLabel(values: string[]): string {
  if (values.length === 0) return 'All categories';
  if (values.length <= 2) return values.map(formatFacetValue).join(', ');
  return `${values.length} categories`;
}

/** A profile with no section keeps the gender that it saved. */
function shoppingForLabel({ shoppingFor, genderPreference }: ShoppingProfileValues): string {
  if (shoppingFor.length > 0) return shoppingFor.map((s) => SECTION_LABELS[s]).join(', ');
  return genderPreference ? genderLabel(genderPreference) : 'Everything';
}

/** What each Settings row shows. A user who skipped onboarding sees "Not set". */
export function profileRowValues(values: ShoppingProfileValues, isOnboarded: boolean) {
  if (!isOnboarded) return { shoppingFor: 'Not set', sizes: 'Not set', categories: 'Not set', price: 'Not set' };
  return {
    shoppingFor: shoppingForLabel(values),
    sizes: sizesLabel(values.sizePreferences, values.shoppingFor),
    categories: categoriesLabel(values.categoryPreferences),
    price: priceLabel(values.priceMin, values.priceMax),
  };
}
