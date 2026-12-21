import { Product } from '../types';

/** Max items per discovery horizontal row (performance + layout). */
export const DISCOVERY_ROW_LIMIT = 28;

/** When `tags` is empty, returns `products` unchanged. Otherwise keeps products that have at least one matching tag (case-insensitive). */
export function applyTagFilter(products: Product[], tags: string[]): Product[] {
  if (!tags.length) return products;
  const lower = tags.map(t => t.toLowerCase());
  return products.filter(p => p.tags.some(tag => lower.includes(tag.toLowerCase())));
}

/** Longest run of products from one store that a feed may show. A starting value; tune here. */
export const MAX_STORE_RUN = 2;

/** `Math.random()` when `nonce` is 0, otherwise a seeded generator so the same nonce gives the same order. */
export function makeRandom(nonce = 0): () => number {
  if (nonce === 0) return () => Math.random();
  let seed = nonce >>> 0;
  return () => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 0x100000000;
  };
}

function shuffleInPlace<T>(items: T[], rand: () => number): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

/**
 * Random order that keeps any one store from repeating more than `maxRun` times in a row.
 * Each step picks a store at random, weighted by how many products it has left, and skips the
 * store whose run just hit the limit. `lastStore` is the store that ends the list this one is
 * appended to, so the join obeys the limit too. A run longer than `maxRun` happens only when
 * a single store has products left (nothing else can be placed), and then they are appended.
 */
export function spreadByStore(
  items: Product[],
  options: { maxRun?: number; rand?: () => number; lastStore?: string | null; lastStoreRun?: number } = {}
): Product[] {
  const { maxRun = MAX_STORE_RUN, rand = Math.random, lastStore = null, lastStoreRun = 1 } = options;
  const groups = new Map<string, Product[]>();
  for (const item of items) {
    const group = groups.get(item.store);
    if (group) group.push(item);
    else groups.set(item.store, [item]);
  }
  const queues = [...groups.entries()].map(([store, list]) => ({ store, list: shuffleInPlace(list, rand) }));
  const out: Product[] = [];
  let runStore = lastStore;
  let run = lastStore === null ? 0 : lastStoreRun;
  let remaining = items.length;
  while (remaining > 0) {
    const open = queues.filter(q => q.list.length > 0 && !(q.store === runStore && run >= maxRun));
    if (open.length === 0) {
      // Only the store that hit the limit has products left.
      for (const q of queues) out.push(...q.list.splice(0));
      break;
    }
    // A store that is about to have more left than the others can separate must go now,
    // or the end of the list becomes one long run.
    const tight = open.find(q => q.list.length >= maxRun * (remaining - q.list.length) && remaining > q.list.length);
    const weight = open.reduce((sum, q) => sum + q.list.length, 0);
    let pick = tight ?? open[open.length - 1];
    if (!tight) {
      let r = rand() * weight;
      for (const q of open) {
        r -= q.list.length;
        if (r < 0) {
          pick = q;
          break;
        }
      }
    }
    out.push(pick.list.pop() as Product);
    remaining--;
    if (pick.store === runStore) run++;
    else {
      runStore = pick.store;
      run = 1;
    }
  }
  return out;
}

/** Spread-by-store shuffle, then take up to `count` items. Pass `shuffleNonce > 0` to vary order when inputs are unchanged (e.g. pull-to-refresh); `0` uses `Math.random()`. */
export function shufflePick(items: Product[], count: number, shuffleNonce = 0): Product[] {
  return spreadByStore(items, { rand: makeRandom(shuffleNonce) }).slice(0, Math.min(count, items.length));
}
