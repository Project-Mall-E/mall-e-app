import { formatStoreName } from './storeName';

export type StoreEntry = {
  /** Raw stored name. This is the follow key. */
  name: string;
  /** Name the user sees. */
  display: string;
};

export type StoreSection = {
  /** "A" to "Z", or "#" for a digit or symbol. */
  title: string;
  data: StoreEntry[];
};

/** Lower case with accents removed, so "Éclair" and "eclair" compare alike. */
export function foldText(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

/** True when the typed text is part of the store name, with or without spaces between words. */
export function storeMatchesQuery(store: string, query: string): boolean {
  const squash = (text: string) => foldText(text).replace(/[\s_-]+/g, '');
  const needle = squash(query);
  // A query of separators only matches nothing, not every store.
  if (!needle) return query.trim() === '';
  return squash(formatStoreName(store)).includes(needle);
}

function letterOf(display: string): string {
  const first = foldText(display).charAt(0).toUpperCase();
  return first >= 'A' && first <= 'Z' ? first : '#';
}

/** Order of two stores by the name the user sees. */
export function compareStores(a: StoreEntry, b: StoreEntry): number {
  return (
    a.display.localeCompare(b.display, undefined, { sensitivity: 'base' }) ||
    a.name.localeCompare(b.name)
  );
}

/** Sort stores by the name the user sees and group them under sticky letter headers. "#" goes last. */
export function groupStoresByLetter(names: string[]): StoreSection[] {
  const seen = new Set<string>();
  const entries: StoreEntry[] = [];
  for (const name of names) {
    const display = formatStoreName(name);
    if (!display || seen.has(name)) continue;
    seen.add(name);
    entries.push({ name, display });
  }
  entries.sort(compareStores);
  const byLetter = new Map<string, StoreEntry[]>();
  for (const entry of entries) {
    const letter = letterOf(entry.display);
    const list = byLetter.get(letter);
    if (list) list.push(entry);
    else byLetter.set(letter, [entry]);
  }
  const letters = [...byLetter.keys()].sort((a, b) => {
    if (a === '#') return 1;
    if (b === '#') return -1;
    return a < b ? -1 : 1;
  });
  return letters.map((title) => ({ title, data: byLetter.get(title) ?? [] }));
}
