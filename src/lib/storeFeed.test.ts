import { fetchStoreBatch, FeedPage, firstPage } from './storeFeed';
import { supabase } from './supabase';
import { FeedArgs, shuffledByStore } from '../testUtils/shuffledByStore';

const ids = (from: number, count: number) => Array.from({ length: count }, (_, i) => from - i);
const CATALOG: Record<string, number[]> = { a: ids(1000, 70), b: ids(500, 45), c: ids(100, 3) };
const FILTERS = {
  gender: 'womens',
  category: 'tops',
  colours: ['red'],
  price_min: 25,
  price_max: 50,
  only_on_sale: true,
};

const rpc = supabase.rpc as jest.Mock;
const sent = () => rpc.mock.calls.map(c => c[1]);

beforeEach(() => {
  rpc.mockReset().mockImplementation((_name: string, args: FeedArgs) => shuffledByStore(CATALOG, args));
  // Seed 0: the stand-in gives each store newest first, so the cursors below are known.
  jest.spyOn(Math, 'random').mockReturnValue(0);
});

afterEach(() => jest.restoreAllMocks());

describe('fetchStoreBatch', () => {
  it('asks for every store in one request, with no store list and no cursors', async () => {
    await fetchStoreBatch(firstPage([]), FILTERS, 20);
    expect(rpc.mock.calls).toEqual([
      [
        'shuffled_products_by_store',
        { ...FILTERS, seed: expect.any(Number), recent_pool: null, stores: null, page_size: 20, cursors: null },
      ],
    ]);
  });

  it('gives each store that has more its own cursor and leaves out a finished store', async () => {
    const { next } = await fetchStoreBatch(firstPage([]), FILTERS, 20);
    expect(next).toMatchObject({ stores: ['a', 'b'], cursors: { a: { id: 981, floor: 0 }, b: { id: 481, floor: 0 } } });
  });

  it('makes a new seed for each load', async () => {
    jest.spyOn(Math, 'random').mockReturnValueOnce(0.25).mockReturnValueOnce(0.75);
    await fetchStoreBatch(firstPage([]), FILTERS, 20);
    await fetchStoreBatch(firstPage([]), FILTERS, 20);
    expect(sent().map(args => args.seed)).toEqual([2 ** 29, 3 * 2 ** 29]);
  });

  it('sends the same seed and recent pool with every page, and keeps each store\'s pool floor', async () => {
    const first = firstPage([], 30);
    const { next } = await fetchStoreBatch(first, FILTERS, 20);
    await fetchStoreBatch(next as FeedPage, FILTERS, 20);
    expect(sent().map(args => args.seed)).toEqual([first.seed, first.seed]);
    expect(sent().map(args => args.recent_pool)).toEqual([30, 30]);
    expect(sent()[1].cursors).toEqual({ a: { id: 981, floor: 971 }, b: { id: 481, floor: 471 } });
  });

  it('reads three pages and more with no product twice and no store skipped', async () => {
    const seen: string[] = [];
    let page: FeedPage | null = firstPage([]);
    let pages = 0;
    while (page) {
      const batch: Awaited<ReturnType<typeof fetchStoreBatch>> = await fetchStoreBatch(page, FILTERS, 20);
      seen.push(...batch.products.map(p => p.item_link));
      page = batch.next;
      pages++;
    }
    expect(pages).toBe(4);
    expect(rpc).toHaveBeenCalledTimes(4);
    expect(sent().map(args => args.stores)).toEqual([null, ['a', 'b'], ['a', 'b'], ['a']]);
    const all = Object.values(CATALOG).flat().map(id => `https://shop/${id}`);
    expect([...seen].sort()).toEqual(all.sort());
  });

  it('never asks for more rows than the database gives, so a long store is not taken as finished', async () => {
    const long = { a: ids(1000, 150) };
    rpc.mockImplementation((_name: string, args: FeedArgs) => shuffledByStore(long, args));
    const { next } = await fetchStoreBatch(firstPage([]), FILTERS, 150);
    expect(sent()[0].page_size).toBe(100);
    expect(next?.cursors).toEqual({ a: { id: 901, floor: 0 } });
  });

  it('throws when the request fails, also when the function is not on the server', async () => {
    const missing = { code: 'PGRST202', message: 'Could not find the function' };
    rpc.mockResolvedValue({ data: null, error: missing });
    await expect(fetchStoreBatch(firstPage(['a']), FILTERS, 20)).rejects.toBe(missing);
  });
});
