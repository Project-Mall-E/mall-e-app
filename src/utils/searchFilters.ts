/** Filter state for the search screen and the arguments of the `search_catalog` RPCs. */
import { hasSizeFilter, sizesArgument } from './sizeFilters';
import type { ProfileFit } from './profileFit';
import type { RpcRow } from '../types/db';

export type SearchFilters = {
  stores: string[];
  gender: string | null;
  category: string | null;
  colours: string[];
  priceMin: number | null;
  priceMax: number | null;
  onSale: boolean;
  sizeRanges: string[];
  /** "system:value", for example "letter:m". */
  sizes: string[];
  /** Only with the gender Kids: girls, boys, toddler, baby. */
  kidsSections: string[];
  /** Also show products with no size information. */
  includeUnknownSizes: boolean;
  /** The shopping profile's sections and sizes, while the Gender filter is the profile's own. */
  fit: ProfileFit | null;
};

export const EMPTY_FILTERS: SearchFilters = {
  stores: [],
  gender: null,
  category: null,
  colours: [],
  priceMin: null,
  priceMax: null,
  onSale: false,
  sizeRanges: [],
  sizes: [],
  kidsSections: [],
  includeUnknownSizes: false,
  fit: null,
};

export const SEARCH_PAGE_SIZE = 40;

export function hasActiveFilters(f: SearchFilters): boolean {
  return (
    f.stores.length > 0 ||
    f.gender !== null ||
    f.category !== null ||
    f.colours.length > 0 ||
    f.priceMin !== null ||
    f.priceMax !== null ||
    f.onSale ||
    f.kidsSections.length > 0 ||
    f.fit !== null ||
    hasSizeFilter(f)
  );
}

export function countActiveFilters(f: SearchFilters): number {
  return (
    f.stores.length +
    f.colours.length +
    (f.gender !== null ? 1 : 0) +
    (f.category !== null ? 1 : 0) +
    (f.priceMin !== null || f.priceMax !== null ? 1 : 0) +
    (f.onSale ? 1 : 0) +
    f.kidsSections.length +
    f.sizes.length +
    f.sizeRanges.length
  );
}

/** Who the products are for: the profile's sections, else the Gender and kids section filters. */
function whoArgs(f: SearchFilters) {
  if (f.fit) {
    const genders = f.fit.sections.filter(s => s === 'womens' || s === 'mens');
    const kids = f.fit.sections.filter(s => s !== 'womens' && s !== 'mens');
    return {
      gender: null,
      ...(genders.length > 0 ? { genders } : {}),
      ...(kids.length > 0 ? { kids_sections: kids } : {}),
    };
  }
  const sections = f.gender === 'kids' ? f.kidsSections : [];
  // The server adds `gender` to the sections, and "kids" means every child.
  return sections.length > 0 ? { gender: null, kids_sections: sections } : { gender: f.gender };
}

/** Sizes the user picks win over the profile's. Sent only when there are some. */
function sizeArgs(f: SearchFilters) {
  const picked = hasSizeFilter(f);
  const saved = !picked && f.fit && !f.fit.allSizes ? f.fit : null;
  const ranges = saved ? saved.sizeRanges : f.sizeRanges;
  const sizes = saved ? saved.sizes : f.sizes.length > 0 ? sizesArgument(f) : [];
  // The profile is a preference: products with no size or gender information follow the known ones.
  // Picked filters show only known matches unless the user includes the rest.
  const prefer = picked ? f.includeUnknownSizes : f.fit !== null;
  return {
    ...(ranges.length > 0 ? { size_ranges: ranges } : {}),
    ...(sizes.length > 0 ? { sizes } : {}),
    ...(prefer ? { match_mode: 'prefer' as const } : {}),
  };
}

/** Same filters and query for the page RPC and the facet-count RPC. */
export function buildFilterArgs(q: string, f: SearchFilters) {
  return {
    q,
    stores: f.stores.length > 0 ? f.stores : null,
    ...whoArgs(f),
    category: f.category,
    colours: f.colours.length > 0 ? f.colours : null,
    price_min: f.priceMin,
    price_max: f.priceMax,
    only_on_sale: f.onSale ? true : null,
    ...sizeArgs(f),
  };
}

export type FacetOption = { value: string; count: number };

export type SearchFacets = {
  store: FacetOption[];
  gender: FacetOption[];
  category: FacetOption[];
  colour: FacetOption[];
  size_range: FacetOption[];
  size: FacetOption[];
  kids_section: FacetOption[];
  /** Products on sale for the current query and filters (0 when none). */
  onSale: number;
};

const noFacets = (): SearchFacets => ({
  store: [], gender: [], category: [], colour: [], size_range: [], size: [], kids_section: [], onSale: 0,
});

export const EMPTY_FACETS: SearchFacets = noFacets();

/** The columns of `search_catalog_facets`. The values are checked here. */
type FacetRow = { [K in keyof RpcRow<'search_catalog_facets'>]?: unknown };

export function parseFacets(rows: readonly FacetRow[] | null): SearchFacets {
  const out = noFacets();
  for (const row of rows ?? []) {
    const count = Number(row?.n);
    if (!Number.isFinite(count)) continue;
    const value = String(row?.value ?? '');
    switch (row?.facet) {
      case 'store':
      case 'gender':
      case 'category':
      case 'colour':
      case 'size_range':
      case 'size':
      case 'kids_section':
        if (value) out[row.facet].push({ value, count });
        break;
      case 'on_sale':
        out.onSale = count;
        break;
    }
  }
  return out;
}

/** Selected values stay in the list with a count of 0 so the user can still clear them. */
export function withSelected(options: FacetOption[], selected: string[]): FacetOption[] {
  const known = new Set(options.map(o => o.value));
  return [...options, ...selected.filter(v => !known.has(v)).map(value => ({ value, count: 0 }))];
}

export const PRICE_BANDS: { label: string; min: number | null; max: number | null }[] = [
  { label: 'Under $25', min: null, max: 25 },
  { label: '$25 to $50', min: 25, max: 50 },
  { label: '$50 to $100', min: 50, max: 100 },
  { label: '$100 and up', min: 100, max: null },
];

// The database spells this color the British way. Only the shown text changes.
const COLOR_LABELS = new Map([['grey', 'Gray']]);

// A Map, so that a tag such as "constructor" does not find an inherited object property.
const GENDER_LABELS = new Map([
  ['mens', "Men's"],
  ['womens', "Women's"],
]);

/** Product tag as shown on screen. Search with the tag itself, not with this label. */
export function formatTagLabel(tag: string): string {
  return GENDER_LABELS.get(tag.toLowerCase()) ?? tag;
}

export type TagSearch = { query: string; filters: SearchFilters };

/**
 * Store tags that are searched as words. The category filter is not used for garments: only a small
 * part of the catalogue has a category, so it would hide most products of the tag.
 */
const TEXT_TAGS = [
  'accessories', 'activewear', 'bags', 'bottoms', 'casual', 'dresses', 'formal', 'jeans', 'kids',
  'outerwear', 'sets', 'shoes', 'shorts', 'skirts', 'sleepwear', 'suits', 'sweaters', 'swimwear',
  't-shirts', 'tops', 'underwear', 'vacation', 'workwear',
];

const TAG_SEARCHES = new Map<string, TagSearch>([
  ['womens', { query: '', filters: { ...EMPTY_FILTERS, gender: 'womens' } }],
  ['mens', { query: '', filters: { ...EMPTY_FILTERS, gender: 'mens' } }],
  ['sale', { query: '', filters: { ...EMPTY_FILTERS, onSale: true } }],
  ...TEXT_TAGS.map((tag): [string, TagSearch] => [tag, { query: tag, filters: EMPTY_FILTERS }]),
]);

/** What Search shows for a product tag. Null when search has nothing that means the same. */
export function tagSearch(tag: string): TagSearch | null {
  return TAG_SEARCHES.get(tag.trim().toLowerCase()) ?? null;
}

/** Raw facet value such as "womens" or "t-shirts" as a label. */
export function formatFacetValue(value: string): string {
  const known = GENDER_LABELS.get(value.toLowerCase()) ?? COLOR_LABELS.get(value.toLowerCase());
  if (known) return known;
  const spaced = value.replace(/[-_]+/g, ' ').trim();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}
