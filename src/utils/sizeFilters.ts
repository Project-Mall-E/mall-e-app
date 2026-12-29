/**
 * The size filter: which size systems fit the gender and category, the order and names of the sizes,
 * and the `sizes` search argument. A size is "system:value", as the facet counts give it.
 */
import type { SearchFilters, FacetOption } from './searchFilters';
import { sizeRangeLabels, sortSizes } from './sizes';

export const KIDS_SECTIONS = ['girls', 'boys', 'toddler', 'baby'] as const;

const ADULT_CLOTHING = ['letter', 'numeric', 'waist', 'one-size'];
const KIDS_CLOTHING: Record<string, string[]> = {
  girls: ['kids', 'letter'],
  boys: ['kids', 'letter'],
  toddler: ['toddler'],
  baby: ['baby'],
};
const SHOES: Record<string, string> = { womens: 'shoe-women', mens: 'shoe-men', kids: 'shoe-kids' };

type Scope = Pick<SearchFilters, 'gender' | 'category' | 'kidsSections'>;

/** The size systems that fit. With no category, clothing sizes; shoes need the Shoes category. */
export function sizeSystems({ gender, category, kidsSections }: Scope): string[] {
  if (category === 'shoes') {
    return gender && SHOES[gender] ? [SHOES[gender]] : Object.values(SHOES);
  }
  if (category === 'accessories') return ['one-size'];

  const sections: string[] = kidsSections.length > 0 ? kidsSections : [...KIDS_SECTIONS];
  const kids = [...new Set(sections.flatMap(s => KIDS_CLOTHING[s] ?? []))];
  let systems: string[];
  if (gender === 'kids') systems = [...kids, 'one-size'];
  else if (gender === 'womens' || gender === 'mens') systems = ADULT_CLOTHING;
  else systems = [...new Set([...kids, ...ADULT_CLOTHING])];
  // Tops and dresses are not sold by the waist.
  return category === 'tops' || category === 'dresses' ? systems.filter(s => s !== 'waist') : systems;
}

/** Null when every range fits. */
export function fittingRanges(gender: string | null, kidsSections: string[]): string[] | null {
  if (gender === 'womens') return ['standard', 'plus', 'petite', 'tall', 'maternity'];
  if (gender === 'mens') return ['standard', 'big-tall', 'tall'];
  if (gender === 'kids') {
    const onlySmall = kidsSections.length > 0 && kidsSections.every(s => s === 'toddler' || s === 'baby');
    return onlySmall ? ['standard'] : ['standard', 'plus'];
  }
  return null;
}

const systemOf = (size: string) => size.slice(0, size.indexOf(':'));
const valueOf = (size: string) => size.slice(size.indexOf(':') + 1);

export function hasSizeFilter(f: SearchFilters): boolean {
  return f.sizes.length > 0 || f.sizeRanges.length > 0;
}

export function withoutSizes(f: SearchFilters): SearchFilters {
  return { ...f, sizes: [], sizeRanges: [], includeUnknownSizes: false };
}

/**
 * Drops the sections, ranges and sizes that the gender and category no longer fit, and the profile's
 * sections and sizes once another gender or a kids section is picked.
 */
export function fitSizeFilters(f: SearchFilters): SearchFilters {
  const kidsSections = f.gender === 'kids' ? f.kidsSections : [];
  const systems = sizeSystems({ ...f, kidsSections });
  const ranges = fittingRanges(f.gender, kidsSections);
  const next = {
    ...f,
    fit: f.fit && f.gender === f.fit.gender && kidsSections.length === 0 ? f.fit : null,
    kidsSections,
    sizes: f.sizes.filter(s => systems.includes(systemOf(s))),
    sizeRanges: ranges ? f.sizeRanges.filter(r => ranges.includes(r)) : f.sizeRanges,
  };
  return { ...next, includeUnknownSizes: next.includeUnknownSizes && hasSizeFilter(next) };
}

/** The `sizes` argument: each size counts for the products of the chosen section. */
export function sizesArgument({ gender, kidsSections, sizes }: SearchFilters) {
  let sections: (string | null)[] = [null];
  if (gender === 'womens' || gender === 'mens') sections = [gender];
  else if (gender === 'kids') sections = kidsSections.length > 0 ? [...kidsSections].sort() : ['kids'];
  return sections.map(section => (section ? { section, sizes } : { sizes }));
}

/** The counted sizes that fit, plus the chosen ones, smallest first. */
export function sizeOptionsFor(filters: SearchFilters, counted: FacetOption[]): FacetOption[] {
  const systems = sizeSystems(filters);
  const counts = new Map(counted.filter(o => systems.includes(systemOf(o.value))).map(o => [o.value, o.count]));
  for (const chosen of filters.sizes) if (!counts.has(chosen)) counts.set(chosen, 0);
  const sorted = sortSizes(
    [...counts.keys()].map(key => {
      const system = systemOf(key);
      // The sort reads "14W" and "M" in capitals, but splits a waist size on a small "x".
      const value = system === 'waist' ? valueOf(key) : valueOf(key).toUpperCase();
      return { label: key, system, value, in_stock: null };
    })
  );
  return sorted.map(s => ({ value: s.label, count: counts.get(s.label) ?? 0 }));
}

function shownValue(size: string): string {
  if (systemOf(size) === 'one-size') return 'One size';
  return systemOf(size) === 'waist' ? valueOf(size) : valueOf(size).toUpperCase();
}

const SHOE_NAMES: Record<string, string> = { 'shoe-women': "Women's", 'shoe-men': "Men's", 'shoe-kids': "Kids'" };

/** The name of a size in the option list. `listed` are all the sizes shown with it. */
export function sizeOptionLabel(size: string, listed: string[]): string {
  const system = systemOf(size);
  const has = (name: string) => listed.some(s => systemOf(s) === name);
  if (SHOE_NAMES[system]) {
    const mixed = Object.keys(SHOE_NAMES).filter(has).length > 1;
    return mixed ? `${SHOE_NAMES[system]} ${shownValue(size)}` : shownValue(size);
  }
  if (system === 'waist') return `Waist ${shownValue(size)}`;
  // "8" alone could be a women's or a kids size.
  if (system === 'kids' && has('numeric')) return `Kids ${shownValue(size)}`;
  return shownValue(size);
}

/** The name of a chosen size on its own, for a chip or a message. */
export function sizeChipLabel(size: string): string {
  const system = systemOf(size);
  if (SHOE_NAMES[system]) return `${SHOE_NAMES[system]} shoe ${shownValue(size)}`;
  if (system === 'waist') return `Waist ${shownValue(size)}`;
  if (system === 'one-size') return shownValue(size);
  return system === 'kids' ? `Kids size ${shownValue(size)}` : `Size ${shownValue(size)}`;
}

export const rangeLabel = (range: string): string => sizeRangeLabels([range])[0] ?? range;
