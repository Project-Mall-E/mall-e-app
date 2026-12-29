import { SearchFilters, PRICE_BANDS, formatFacetValue } from './searchFilters';
import { formatStoreName } from './storeName';
import { rangeLabel, sizeChipLabel } from './sizeFilters';
import { sectionsLabel } from './profileFit';

export type FilterChip = {
  key: string;
  label: string;
  /** The filters with this chip's choice removed. */
  without: (f: SearchFilters) => SearchFilters;
};

function priceLabel(min: number | null, max: number | null): string {
  const band = PRICE_BANDS.find(b => b.min === min && b.max === max);
  if (band) return band.label;
  if (min !== null && max !== null) return `$${min} to $${max}`;
  if (min !== null) return `$${min} and up`;
  return `Under $${max}`;
}

/** One chip per active filter, in the order the user cares about: gender, sizes, stores, category, price, colours, sale. */
export function filterChips(f: SearchFilters): FilterChip[] {
  const chips: FilterChip[] = [];
  // With the profile's sections in force they say who, also when the Gender filter cannot hold them.
  if (f.fit || f.gender) {
    chips.push({
      key: 'gender',
      label: f.fit ? sectionsLabel(f.fit.sections) : formatFacetValue(f.gender as string),
      without: x => ({ ...x, gender: null, fit: null }),
    });
  }
  for (const section of f.kidsSections) {
    chips.push({
      key: `kids:${section}`,
      label: formatFacetValue(section),
      without: x => ({ ...x, kidsSections: x.kidsSections.filter(v => v !== section) }),
    });
  }
  for (const range of f.sizeRanges) {
    chips.push({
      key: `range:${range}`,
      label: rangeLabel(range),
      without: x => ({ ...x, sizeRanges: x.sizeRanges.filter(v => v !== range) }),
    });
  }
  for (const size of f.sizes) {
    chips.push({
      key: `size:${size}`,
      label: sizeChipLabel(size),
      without: x => ({ ...x, sizes: x.sizes.filter(v => v !== size) }),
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
      label: f.colours.length === 1 ? formatFacetValue(f.colours[0]) : `${f.colours.length} colors`,
      without: x => ({ ...x, colours: [] }),
    });
  }
  if (f.onSale) chips.push({ key: 'onSale', label: 'On sale', without: x => ({ ...x, onSale: false }) });
  return chips;
}

/** "size M, size L" for a message about the size filter. */
export function describeSizes(f: SearchFilters): string {
  return [...f.sizeRanges.map(r => `${rangeLabel(r)} sizes`), ...f.sizes.map(sizeChipLabel)]
    .map(label => label.replace(/^Size /, 'size ').replace(/^Waist /, 'waist ').replace(/^One size$/, 'one size'))
    .join(', ');
}

/** "Men's, 3 shops" for the empty state. */
export function describeFilters(f: SearchFilters): string {
  return filterChips(f)
    .map(c => c.label)
    .join(', ');
}
