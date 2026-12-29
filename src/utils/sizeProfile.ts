/**
 * Who a user shops for and their sizes, as the profile stores them. Sizes are "system:value" with
 * the systems and values that products and the search functions use. They are private: do not log them.
 */

export const SECTIONS = ['womens', 'mens', 'girls', 'boys', 'toddler', 'baby'] as const;
export type Section = (typeof SECTIONS)[number];

export type Garment = 'tops' | 'bottoms' | 'dresses' | 'clothing' | 'shoes';
export type SizeField = 'ranges' | Garment;
export type SectionSizes = Partial<Record<SizeField, string[]>>;
export type SizePreferences = Partial<Record<Section, SectionSizes>>;

export const SECTION_LABELS: Record<Section, string> = {
  womens: "Women's",
  mens: "Men's",
  girls: 'Girls',
  boys: 'Boys',
  toddler: 'Toddler',
  baby: 'Baby',
};

export const FIELD_LABELS: Record<SizeField, string> = {
  ranges: 'Size ranges',
  tops: 'Tops',
  bottoms: 'Bottoms',
  dresses: 'Dresses',
  clothing: 'Clothes',
  shoes: 'Shoes',
};

export const RANGE_LABELS: Record<string, string> = {
  standard: 'Standard',
  plus: 'Plus',
  petite: 'Petite',
  tall: 'Tall',
  'big-tall': 'Big & tall',
  maternity: 'Maternity',
};

const SECTION_RANGES: Record<Section, string[]> = {
  womens: ['plus', 'petite', 'tall', 'maternity'],
  mens: ['big-tall', 'tall'],
  girls: ['plus'],
  boys: ['plus'],
  toddler: [],
  baby: [],
};

const SECTION_GARMENTS: Record<Section, Garment[]> = {
  womens: ['tops', 'bottoms', 'dresses', 'shoes'],
  mens: ['tops', 'bottoms', 'shoes'],
  girls: ['tops', 'bottoms', 'dresses', 'shoes'],
  boys: ['tops', 'bottoms', 'shoes'],
  toddler: ['clothing', 'shoes'],
  baby: ['clothing', 'shoes'],
};

const of = (system: string, values: (string | number)[]) => values.map((v) => `${system}:${v}`);
const run = (from: number, to: number, step = 1) =>
  Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);

const WOMENS_LETTERS = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL'];
const MENS_LETTERS = ['XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL'];
const KIDS_CLOTHES = [...of('kids', [4, 5, 6, 7, 8, 10, 12, 14, 16, 18, 20]), ...of('letter', ['XS', 'S', 'M', 'L', 'XL'])];

function womensOptions(garment: Garment, ranges: string[]): string[] {
  if (garment === 'shoes') return of('shoe-women', run(5, 12, 0.5));
  const plus = ranges.includes('plus');
  const letters = [
    ...of('letter', WOMENS_LETTERS),
    ...(plus ? of('letter', ['0X', '1X', '2X', '3X', '4X', '5X', '6X']) : []),
    ...(ranges.includes('petite') ? of('letter', ['XXSP', 'XSP', 'SP', 'MP', 'LP', 'XLP']) : []),
  ];
  const numbers = [
    ...of('numeric', ['00', ...run(0, 24, 2)]),
    ...(plus ? run(14, 28, 2).map((n) => `numeric:${n}W`) : []),
  ];
  if (garment === 'tops') return letters;
  if (garment === 'dresses') return [...letters, ...numbers];
  return [...letters, ...numbers, ...of('waist', run(23, 36))];
}

function mensOptions(garment: Garment, ranges: string[]): string[] {
  if (garment === 'shoes') return of('shoe-men', [...run(7, 13, 0.5), ...run(14, 16)]);
  const letters = [
    ...of('letter', MENS_LETTERS),
    ...(ranges.includes('big-tall') ? of('letter', ['4XL', '5XL', '6XL']) : []),
    ...(ranges.includes('big-tall') || ranges.includes('tall')
      ? of('letter', ['ST', 'MT', 'LT', 'XLT', 'XXLT', '3XLT'])
      : []),
  ];
  return garment === 'bottoms' ? [...letters, ...of('waist', run(28, 44))] : letters;
}

function baseOptions(section: Section, garment: Garment, ranges: string[]): string[] {
  switch (section) {
    case 'womens':
      return womensOptions(garment, ranges);
    case 'mens':
      return mensOptions(garment, ranges);
    case 'girls':
    case 'boys':
      return garment === 'shoes' ? of('shoe-kids', run(1, 13)) : KIDS_CLOTHES;
    case 'toddler':
      return garment === 'shoes' ? of('shoe-kids', run(4, 10)) : of('toddler', ['2T', '3T', '4T', '5T']);
    case 'baby':
      return garment === 'shoes'
        ? of('shoe-kids', run(0, 4))
        : of('baby', ['NB', '0-3M', '3M', '3-6M', '6M', '6-9M', '9M', '6-12M', '9-12M', '12M', '12-18M', '18M', '18-24M', '24M']);
  }
}

export const sectionFields = (section: Section): SizeField[] => [
  ...(SECTION_RANGES[section].length > 0 ? (['ranges'] as const) : []),
  ...SECTION_GARMENTS[section],
];

/** The choices of one field. A saved value that is not offered stays listed, so it can be cleared. */
export function sizeOptions(section: Section, field: SizeField, sizes: SectionSizes): string[] {
  const offered =
    field === 'ranges' ? SECTION_RANGES[section] : baseOptions(section, field, sizes.ranges ?? []);
  return [...offered, ...(sizes[field] ?? []).filter((v) => !offered.includes(v))];
}

export function optionLabel(field: SizeField, option: string): string {
  if (field === 'ranges') return RANGE_LABELS[option] ?? option;
  const value = option.slice(option.indexOf(':') + 1);
  // Women's bottoms offers both a size 24 and a waist of 24 inches.
  return option.startsWith('waist:') ? `Waist ${value}` : value;
}

export function toggleSize(
  prefs: SizePreferences,
  section: Section,
  field: SizeField,
  option: string,
): SizePreferences {
  const picked = prefs[section]?.[field] ?? [];
  const next = picked.includes(option) ? picked.filter((v) => v !== option) : [...picked, option];
  return { ...prefs, [section]: { ...prefs[section], [field]: next } };
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Reads the `size_preferences` JSON column. A part with the wrong shape is left out. Names this version
 * does not know are kept, so that a save does not remove them.
 */
export function readSizePreferences(value: unknown): SizePreferences | null {
  if (!isObject(value)) return null;
  return Object.fromEntries(
    Object.entries(value).flatMap(([section, fields]) => {
      if (!isObject(fields)) return [];
      const lists = Object.entries(fields).flatMap(([field, list]) =>
        Array.isArray(list) ? [[field, list.filter((v): v is string => typeof v === 'string')]] : [],
      );
      return [[section, Object.fromEntries(lists)]];
    }),
  );
}

/** Only the chosen sections and the fields that hold a value. Null when nothing is left. */
export function cleanSizes(prefs: SizePreferences, sections: Section[]): SizePreferences | null {
  const out: SizePreferences = {};
  for (const section of sections) {
    const filled = Object.entries(prefs[section] ?? {}).filter(([, values]) => values.length > 0);
    if (filled.length > 0) out[section] = Object.fromEntries(filled);
  }
  return Object.keys(out).length > 0 ? out : null;
}

/** Sections in the fixed order, without values this version does not know. */
export const knownSections = (values: readonly string[] | null | undefined): Section[] =>
  SECTIONS.filter((s) => values?.includes(s));

const CHILD_SECTIONS: Section[] = ['girls', 'boys', 'toddler', 'baby'];

/** The one gender the search filters can hold for these sections. Null means show everything. */
export function genderForSections(sections: Section[]): string | null {
  if (sections.length === 0) return null;
  if (sections.every((s) => CHILD_SECTIONS.includes(s))) return 'kids';
  return sections.length === 1 ? sections[0] : null;
}

/** The value of the old `gender_preference` column, which installed app versions read. */
export function genderColumnFor(sections: Section[]): string | null {
  return sections.length === 1 ? genderForSections(sections) : null;
}

/** The sections that a gender choice stands for. */
export function sectionsForGender(gender: string | null): Section[] {
  if (gender === 'womens' || gender === 'mens') return [gender];
  return gender === 'kids' ? [...CHILD_SECTIONS] : [];
}

/** One line for Settings, for example "Women's: Plus, M, 8; Girls: 10". */
export function sizesLabel(prefs: SizePreferences | null, sections: Section[]): string {
  const clean = cleanSizes(prefs ?? {}, sections);
  if (!clean) return 'Not set';
  return sections
    .flatMap((section) => {
      const sizes = clean[section];
      if (!sizes) return [];
      const labels = sectionFields(section).flatMap((field) =>
        (sizes[field] ?? []).map((option) => optionLabel(field, option)),
      );
      return `${SECTION_LABELS[section]}: ${[...new Set(labels)].join(', ')}`;
    })
    .join('; ');
}

/** The sections a product is for, from its tags. A product with no such tag can be for any. */
function productSections(tags: string[]): readonly Section[] {
  const lower = tags.map((t) => t.toLowerCase());
  const adult = (['womens', 'mens'] as Section[]).filter((s) => lower.includes(s));
  const named = CHILD_SECTIONS.filter((s) => lower.includes(s));
  const child = named.length > 0 ? named : lower.includes('kids') ? CHILD_SECTIONS : [];
  const found = [...adult, ...child];
  return found.length > 0 ? found : SECTIONS;
}

const GARMENT_TAGS: Partial<Record<string, Garment>> = {
  tops: 'tops',
  't-shirts': 'tops',
  sweaters: 'tops',
  outerwear: 'tops',
  bottoms: 'bottoms',
  jeans: 'bottoms',
  shorts: 'bottoms',
  skirts: 'bottoms',
  dresses: 'dresses',
  shoes: 'shoes',
};

/** The size fields a product's tags point to. A product with no garment tag can use any. */
function productGarments(tags: string[]): (field: string) => boolean {
  const found = new Set(tags.flatMap((t) => (Object.hasOwn(GARMENT_TAGS, t.toLowerCase()) ? GARMENT_TAGS[t.toLowerCase()]! : [])));
  if (found.size === 0) return (field) => field !== 'ranges';
  // Toddler and baby hold one "clothing" field for everything that is not a shoe.
  if ([...found].some((g) => g !== 'shoes')) found.add('clothing');
  return (field) => found.has(field as Garment);
}

/** The saved sizes that apply to a product with these tags. */
export function savedSizesFor(prefs: SizePreferences | null, shoppingFor: Section[], tags: string[]) {
  const sections = productSections(tags).filter((s) => shoppingFor.includes(s));
  const applies = productGarments(tags);
  return sections.flatMap((section) =>
    Object.entries(prefs?.[section] ?? {})
      .filter(([field]) => applies(field))
      .flatMap(([, values]) =>
        values.map((v) => ({ system: v.slice(0, v.indexOf(':')), value: v.slice(v.indexOf(':') + 1) })),
      ),
  );
}
