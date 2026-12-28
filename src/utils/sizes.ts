import { ProductSize, SavedSize } from '../types';

const SYSTEM_ORDER = [
  'baby', 'toddler', 'kids', 'letter', 'numeric', 'waist', 'shoe-kids', 'shoe-women', 'shoe-men', 'one-size',
];

const LETTERS = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '3XL', '4XL', '5XL', '6XL'];

/** Where a letter value goes: by letter, then petite, regular and tall, with 0X to 6X after all. */
function letterRank(value: string): number | null {
  const plus = /^([0-6])X$/.exec(value);
  if (plus) return 1000 + Number(plus[1]);
  const regular = LETTERS.indexOf(value);
  if (regular >= 0) return regular * 10 + 1;
  const last = value.slice(-1);
  const base = LETTERS.indexOf(value.slice(0, -1));
  if (base >= 0 && last === 'P') return base * 10;
  if (base >= 0 && last === 'T') return base * 10 + 2;
  return null;
}

/** Null for a value that has no place in its system. */
function valueRank(system: string, value: string): number | null {
  if (system === 'letter') return letterRank(value);
  if (system === 'one-size') return 0;
  if (value === 'NB' || value === '00') return -1;
  if (system === 'waist') {
    const [waist, length = '0'] = value.split('x');
    const inches = Number(waist) * 1000 + Number(length);
    return Number.isNaN(inches) ? null : inches;
  }
  // Plus numbers ("14W") and youth shoes ("3Y") come after the whole run below them.
  const after = value.endsWith('W') || value.endsWith('Y') ? 1000 : 0;
  const n = parseFloat(value);
  return Number.isNaN(n) ? null : n + after;
}

function sortKey(size: ProductSize): [number, number] {
  const system = size.system ? SYSTEM_ORDER.indexOf(size.system) : -1;
  if (size.system && system >= 0 && size.value) {
    const rank = valueRank(size.system, size.value);
    if (rank !== null) return [system, rank];
  }
  // A joined letter size such as "XS/S" has no system. It goes by its first part.
  const first = letterRank(size.label.split('/')[0].trim().toUpperCase());
  if (first !== null) return [SYSTEM_ORDER.indexOf('letter'), first + 0.5];
  return [SYSTEM_ORDER.length, 0];
}

/** Smallest first within each size system. Labels that are not known keep the store's order, last. */
export function sortSizes(sizes: ProductSize[]): ProductSize[] {
  return [...sizes].sort((a, b) => {
    const [aSystem, aRank] = sortKey(a);
    const [bSystem, bRank] = sortKey(b);
    return aSystem - bSystem || aRank - bRank;
  });
}

/** Only a size that the store says is in stock is marked as the user's. */
export function isYourSize(size: ProductSize, saved: SavedSize[]): boolean {
  return size.in_stock === true && saved.some(s => s.system === size.system && s.value === size.value);
}

const RANGE_LABELS = new Map([
  ['standard', 'Standard'],
  ['plus', 'Plus'],
  ['petite', 'Petite'],
  ['tall', 'Tall'],
  ['big-tall', 'Big & tall'],
  ['maternity', 'Maternity'],
]);

export const sizeRangeLabels = (ranges: string[]): string[] =>
  ranges.flatMap(range => RANGE_LABELS.get(range) ?? []);
