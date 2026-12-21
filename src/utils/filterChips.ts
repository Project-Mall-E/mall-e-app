import { SearchFilters, PRICE_BANDS, formatFacetValue } from './searchFilters';
import { formatStoreName } from './storeName';

export type FilterChip = {
  key: string;
  label: string;
  /** The filters with this chip's choice removed. */
  without: (f: SearchFilters) => SearchFilters;
};

const GENDER_LABELS: Record<string, string> = { mens: "Men's", womens: "Women's" };

function priceLabel(min: number | null, max: number | null): string {
  const band = PRICE_BANDS.find(b => b.min === min && b.max === max);
  if (band) return band.label;
  if (min !== null && max !== null) return `$${min} to $${max}`;
  if (min !== null) return `$${min} and up`;
  return `Under $${max}`;
}

/** One chip per active filter, in the order the user cares about: gender, stores, category, price, colours, sale. */
export function filterChips(f: SearchFilters): FilterChip[] {
  const chips: FilterChip[] = [];
  if (f.gender) {
    chips.push({
      key: 'gender',
      label: GENDER_LABELS[f.gender] ?? formatFacetValue(f.gender),
      without: x => ({ ...x, gender: null }),
    });
  }
  if (f.stores.length > 0) {
    chips.push({
      key: 'stores',
      label: f.stores.length === 1 ? formatStoreName(f.stores[0]) : `${f.stores.length} shops`,
      without: x => ({ ...x, stores: [] }),
    });
  }
  if (f.category) {
    chips.push({ key: 'category', label: formatFacetValue(f.category), without: x => ({ ...x, category: null }) });
  }
  if (f.priceMin !== null || f.priceMax !== null) {
    chips.push({
      key: 'price',
      label: priceLabel(f.priceMin, f.priceMax),
      without: x => ({ ...x, priceMin: null, priceMax: null }),
    });
  }
  if (f.colours.length > 0) {
    chips.push({
      key: 'colours',
      label: f.colours.length === 1 ? formatFacetValue(f.colours[0]) : `${f.colours.length} colours`,
      without: x => ({ ...x, colours: [] }),
    });
  }
  if (f.onSale) chips.push({ key: 'onSale', label: 'On sale', without: x => ({ ...x, onSale: false }) });
  return chips;
}

/** "Men's, 3 shops" for the empty state. */
export function describeFilters(f: SearchFilters): string {
  return filterChips(f)
    .map(c => c.label)
    .join(', ');
}
