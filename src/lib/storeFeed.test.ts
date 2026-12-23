import { fetchStoreBatch, FeedPage, firstPage } from './storeFeed';
import { supabase } from './supabase';
import { FeedArgs, newestByStore } from '../testUtils/newestByStore';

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
  rpc.mockReset().mockImplementation((_name: string, args: FeedArgs) => newestByStore(CATALOG, args));
});

describe('fetchStoreBatch', () => {
  it('asks for every store in one request, with no store list and no cursors', async () => {
    await fetchStoreBatch(firstPage([]), FILTERS, 20);
    expect(rpc.mock.calls).toEqual([
      ['newest_products_by_store', { ...FILTERS, stores: null, page_size: 20, cursors: null }],
    ]);
  });

  it('gives each store that has more its own cursor and leaves out a finished store', async () => {
    const { next } = await fetchStoreBatch(firstPage([]), FILTERS, 20);
    expect(next).toEqual({ stores: ['a', 'b'], cursors: { a: 981, b: 481 } });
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
    rpc.mockImplementation((_name: string, args: FeedArgs) => newestByStore(long, args));
    const { next } = await fetchStoreBatch(firstPage([]), FILTERS, 150);
    expect(sent()[0].page_size).toBe(100);
    expect(next?.cursors).toEqual({ a: 901 });
  });

  it('throws when the request fails, also when the function is not on the server', async () => {
    const missing = { code: 'PGRST202', message: 'Could not find the function' };
    rpc.mockResolvedValue({ data: null, error: missing });
    await expect(fetchStoreBatch(firstPage(['a']), FILTERS, 20)).rejects.toBe(missing);
  });
});
