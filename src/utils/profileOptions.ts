import { formatFacetValue, PRICE_BANDS } from './searchFilters';
import type { ShoppingProfileValues } from '../hooks/useShoppingProfile';

const GENDER_LABELS: Record<string, string> = { mens: "Men's", womens: "Women's" };
export const genderLabel = (value: string) => GENDER_LABELS[value] ?? formatFacetValue(value);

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

/** What each Settings row shows. A user who skipped onboarding sees "Not set". */
export function profileRowValues(values: ShoppingProfileValues, isOnboarded: boolean) {
  if (!isOnboarded) return { gender: 'Not set', categories: 'Not set', price: 'Not set' };
  return {
    gender: values.genderPreference ? genderLabel(values.genderPreference) : 'Everything',
    categories: categoriesLabel(values.categoryPreferences),
    price: priceLabel(values.priceMin, values.priceMax),
  };
}
