import { spreadByStore, shufflePick, makeRandom, MAX_STORE_RUN } from './discoveryFeed';
import { Product } from '../types';

const make = (store: string, n: number): Product =>
  ({ store, item_name: `${store} ${n}`, item_link: `https://${store}/${n}`, tags: [] } as unknown as Product);
const many = (store: string, count: number) => Array.from({ length: count }, (_, i) => make(store, i));
const longestRun = (list: Product[]) => {
  let best = 0;
  let run = 0;
  list.forEach((p, i) => {
    run = i > 0 && list[i - 1].store === p.store ? run + 1 : 1;
    best = Math.max(best, run);
  });
  return best;
};

describe('spreadByStore', () => {
  it('keeps every item once and never exceeds the run limit with balanced stores', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const input = [...many('a', 30), ...many('b', 20), ...many('c', 10)];
      const out = spreadByStore(input, { rand: makeRandom(seed) });
      expect(out).toHaveLength(60);
      expect(new Set(out.map(p => p.item_link)).size).toBe(60);
      expect(longestRun(out)).toBeLessThanOrEqual(MAX_STORE_RUN);
    }
  });

  it('keeps all items and does not hang when only one store has products', () => {
    const out = spreadByStore(many('a', 7));
    expect(out).toHaveLength(7);
    expect(new Set(out.map(p => p.item_link)).size).toBe(7);
  });

  it('handles an empty list', () => {
    expect(spreadByStore([])).toEqual([]);
  });

  it('with two very uneven stores keeps runs short until the small store runs out', () => {
    const input = [...many('big', 100), ...many('small', 10)];
    const out = spreadByStore(input, { rand: makeRandom(7) });
    expect(out).toHaveLength(110);
    const lastSmall = out.map(p => p.store).lastIndexOf('small');
    expect(longestRun(out.slice(0, lastSmall + 1))).toBeLessThanOrEqual(2);
  });

  it('does not let a large store take the first screens', () => {
    const input = [...many('big', 300), ...many('s1', 30), ...many('s2', 30)];
    const first = spreadByStore(input, { rand: makeRandom(3) }).slice(0, 30);
    expect(first.filter(p => p.store === 'big').length).toBeLessThan(30);
    expect(first.some(p => p.store === 's1')).toBe(true);
    expect(first.some(p => p.store === 's2')).toBe(true);
  });

  it('is stable for the same seed and differs for another', () => {
    const input = [...many('a', 20), ...many('b', 20)];
    const links = (n: number) => spreadByStore(input, { rand: makeRandom(n) }).map(p => p.item_link);
    expect(links(5)).toEqual(links(5));
    expect(links(5)).not.toEqual(links(6));
  });

  it('respects the store and run that already end the list at the join', () => {
    const input = [...many('a', 10), ...many('b', 10)];
    for (let seed = 1; seed <= 30; seed++) {
      const out = spreadByStore(input, { rand: makeRandom(seed), lastStore: 'a', lastStoreRun: 2 });
      expect(out[0].store).toBe('b');
      expect(longestRun([make('a', 98), make('a', 99), ...out])).toBeLessThanOrEqual(2);
    }
  });
});

describe('shufflePick', () => {
  it('returns at most count items with the run limit', () => {
    const input = [...many('a', 40), ...many('b', 40)];
    const out = shufflePick(input, 28, 11);
    expect(out).toHaveLength(28);
    expect(longestRun(out)).toBeLessThanOrEqual(2);
    expect(shufflePick(input, 28, 11).map(p => p.item_link)).toEqual(out.map(p => p.item_link));
  });
});
