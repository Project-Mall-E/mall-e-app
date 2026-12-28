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

function valueRank(system: string, value: string): number {
  if (system === 'letter') return letterRank(value) ?? Number.MAX_SAFE_INTEGER;
  if (value === 'NB' || value === '00') return -1;
  if (system === 'waist') {
    const [waist, length = '0'] = value.split('x');
    return Number(waist) * 1000 + Number(length);
  }
  // Plus numbers ("14W") and youth shoes ("3Y") come after the whole run below them.
  const after = value.endsWith('W') || value.endsWith('Y') ? 1000 : 0;
  const n = parseFloat(value);
  return Number.isNaN(n) ? Number.MAX_SAFE_INTEGER : n + after;
}

function sortKey(size: ProductSize): [number, number] {
  const system = size.system ? SYSTEM_ORDER.indexOf(size.system) : -1;
  if (system >= 0 && size.value) return [system, valueRank(size.system as string, size.value)];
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

const RANGE_LABELS: Record<string, string> = {
  standard: 'Standard',
  plus: 'Plus',
  petite: 'Petite',
  tall: 'Tall',
  'big-tall': 'Big & tall',
  maternity: 'Maternity',
};

export const sizeRangeLabels = (ranges: string[]): string[] =>
  ranges.map(range => RANGE_LABELS[range]).filter(Boolean);
