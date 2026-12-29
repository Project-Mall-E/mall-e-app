import { renderHook, waitFor, act } from '@testing-library/react-native';
import { useSupabaseProductSearch } from './useSupabaseProductSearch';
import { supabase } from '../lib/supabase';
import { EMPTY_FILTERS, SEARCH_PAGE_SIZE, SearchFilters } from '../utils/searchFilters';
import { FeedArgs, seededOrder, shuffledByStore } from '../testUtils/shuffledByStore';

const ids = (from: number, count: number) => Array.from({ length: count }, (_, i) => from - i);

/** The newest rows of the whole catalog, far more than a page, are all from `a`. */
const CATALOG: Record<string, number[]> = { a: ids(10000, 100), b: ids(500, 50), c: ids(100, 25) };

type Args = FeedArgs & { q?: string };

const at = (id: number) => ({ id, floor: 0 });

/** A search with text: one ranked list of all rows. */
const ranked = ({ stores, page_size }: Args) => {
  const data = Object.entries(CATALOG)
    .filter(([store]) => stores === null || stores.includes(store))
    .flatMap(([store, list]) => list.map(id => ({ store, id })))
    .sort((x, y) => y.id - x.id)
    .slice(0, page_size)
    .map(({ store, id }) => ({ id, rank: 0, store, item_link: `https://shop/${id}`, price: id, tags: [] }));
  return Promise.resolve({ data, error: null });
};

const answer = (args: Args) => (args.q === undefined ? shuffledByStore(CATALOG, args) : ranked(args));

const rpc = supabase.rpc as jest.Mock;

/** Answers product requests with `respond`; the chip counts are empty. */
const serve = (respond: (args: Args) => unknown = answer) =>
  rpc.mockImplementation((name: string, args: Args) =>
    name === 'search_catalog_facets' ? Promise.resolve({ data: [], error: null }) : respond(args)
  );

const offline = () => Promise.resolve({ data: null, error: new Error('offline') });

const requests = () => rpc.mock.calls.filter(c => c[0] !== 'search_catalog_facets').map(c => c[1] as Args);

beforeEach(() => {
  rpc.mockReset();
  serve();
  (supabase.from as jest.Mock).mockClear();
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

type Listed = { store: string; item_link: string };
const count = (list: Listed[], store: string) => list.filter(p => p.store === store).length;
const links = (list: Listed[]) => list.map(p => p.item_link);
const longestRun = (list: Listed[]) => {
  let run = 0;
  let longest = 0;
  list.forEach((p, i) => {
    run = i > 0 && list[i - 1].store === p.store ? run + 1 : 1;
    longest = Math.max(longest, run);
  });
  return longest;
};

const home = async (filters: Partial<SearchFilters> = {}, query = '') => {
  const view = await renderHook(() =>
    useSupabaseProductSearch(query, { ...EMPTY_FILTERS, ...filters }, { browseAll: true, mixStores: true })
  );
  await waitFor(() => expect(view.result.current.loading).toBe(false));
  return view;
};

describe('useSupabaseProductSearch with mixStores', () => {
  it('has every selected store in the first load, though the newest rows are all from one', async () => {
    const { result } = await home({ stores: ['a', 'b', 'c'] });
    expect([count(result.current.data, 'a'), count(result.current.data, 'b'), count(result.current.data, 'c')]).toEqual([20, 20, 20]);
    expect(longestRun(result.current.data)).toBeLessThanOrEqual(2);
  });

  it('asks for every store in one request with no store list when none is selected', async () => {
    const { result } = await home();
    expect(requests()).toEqual([expect.objectContaining({ stores: null, page_size: 20, cursors: null })]);
    expect(rpc).toHaveBeenCalledWith('shuffled_products_by_store', expect.anything());
    expect(supabase.from).not.toHaveBeenCalled();
    expect(new Set(result.current.data.map(p => p.store))).toEqual(new Set(['a', 'b', 'c']));
  });

  it('sends the selected stores and every filter in one request', async () => {
    await home({ stores: ['b', 'a'], gender: 'womens', category: 'tops', colours: ['red'], priceMin: 25, priceMax: 50, onSale: true });
    expect(requests()).toEqual([
      {
        stores: ['a', 'b'],
        gender: 'womens',
        category: 'tops',
        colours: ['red'],
        price_min: 25,
        price_max: 50,
        only_on_sale: true,
        seed: expect.any(Number),
        recent_pool: null,
        page_size: 20,
        cursors: null,
      },
    ]);
  });

  it('asks for each next page in one request, without repeats or moved rows, over three pages', async () => {
    const { result } = await home();
    const first = links(result.current.data);
    const { seed } = requests()[0];
    /** The last id of a store after `shown` products. */
    const last = (store: string, shown: number) => seededOrder(CATALOG[store], seed)[shown - 1];
    rpc.mockClear();
    await act(async () => result.current.loadMore());
    expect(requests()).toEqual([
      expect.objectContaining({ stores: ['a', 'b', 'c'], cursors: { a: at(last('a', 20)), b: at(last('b', 20)), c: at(last('c', 20)) } }),
    ]);
    expect(links(result.current.data).slice(0, first.length)).toEqual(first);
    expect(result.current.data).toHaveLength(60 + 20 + 20 + 5);
    // Also where the two pages join.
    expect(longestRun(result.current.data.slice(0, first.length + 3))).toBeLessThanOrEqual(2);
    rpc.mockClear();
    await act(async () => result.current.loadMore());
    expect(requests()).toEqual([expect.objectContaining({ stores: ['a', 'b'], cursors: { a: at(last('a', 40)), b: at(last('b', 40)) } })]);
    expect(new Set(links(result.current.data)).size).toBe(result.current.data.length);
    expect([count(result.current.data, 'a'), count(result.current.data, 'b'), count(result.current.data, 'c')]).toEqual([60, 50, 25]);
  });

  it('ends when every store is finished', async () => {
    const { result } = await home({ stores: ['b', 'c'] });
    await act(async () => result.current.loadMore());
    await act(async () => result.current.loadMore());
    expect(result.current.hasMore).toBe(false);
    expect(result.current.data).toHaveLength(75);
  });

  it('gives a single selected store a full page', async () => {
    const { result } = await home({ stores: ['b'] });
    expect(requests()).toHaveLength(1);
    expect(requests()[0].page_size).toBe(SEARCH_PAGE_SIZE);
    expect(result.current.data).toHaveLength(SEARCH_PAGE_SIZE);
  });

  it('keeps one ranked request, in the order it answers, for a search with text', async () => {
    const { result } = await home({ stores: ['a', 'b'] }, 'dress');
    expect(rpc).toHaveBeenCalledWith('search_catalog', expect.objectContaining({ q: 'dress' }));
    expect(requests().map(r => r.stores)).toEqual([['a', 'b']]);
    expect(links(result.current.data)).toEqual(ids(10000, SEARCH_PAGE_SIZE).map(id => `https://shop/${id}`));
  });

  it('shows an error when the request fails, and recovers on retry', async () => {
    serve(offline);
    const { result } = await home();
    expect(result.current.error?.message).toBe('offline');
    expect(result.current.hasMore).toBe(false);
    serve();
    await act(async () => result.current.retry());
    await waitFor(() => expect(result.current.data).toHaveLength(60));
    expect(result.current.error).toBeNull();
  });

  it('keeps the products on screen when the next page fails', async () => {
    const { result } = await home();
    const before = links(result.current.data);
    serve(offline);
    await act(async () => result.current.loadMore());
    expect(links(result.current.data)).toEqual(before);
    expect(result.current.error).toBeNull();
    expect(result.current.hasMore).toBe(true);
    expect(result.current.moreFailed).toBe(true);
    expect(result.current.loadingMore).toBe(false);
  });

  it('retries the same page of a mixed feed and appends it once', async () => {
    const { result } = await home();
    const before = links(result.current.data);
    serve(offline);
    rpc.mockClear();
    await act(async () => result.current.loadMore());
    await act(async () => result.current.loadMore());
    expect(requests()).toHaveLength(1);
    serve();
    await act(async () => result.current.retryMore());
    expect(requests()[1]).toEqual(requests()[0]);
    expect(result.current.moreFailed).toBe(false);
    expect(links(result.current.data).slice(0, before.length)).toEqual(before);
    expect(result.current.data.length).toBeGreaterThan(before.length);
    expect(new Set(links(result.current.data)).size).toBe(result.current.data.length);
  });

  it('shows different products on refresh and keeps the list while it loads', async () => {
    jest.spyOn(Math, 'random').mockReturnValue(0.25);
    const { result } = await home();
    const before = links(result.current.data);
    let release: () => void = () => {};
    serve(args => new Promise(done => (release = () => done(answer(args)))));
    rpc.mockClear();
    jest.spyOn(Math, 'random').mockReturnValue(0.75);
    await act(async () => result.current.refresh());
    expect(result.current.refreshing).toBe(true);
    expect(links(result.current.data)).toEqual(before);
    await waitFor(() => expect(requests()).toHaveLength(1));
    await act(async () => release());
    await waitFor(() => expect(result.current.refreshing).toBe(false));
    expect([...links(result.current.data)].sort()).not.toEqual([...before].sort());
  });

  it('sends one seed with every page of a load, and a new one on refresh', async () => {
    jest.spyOn(Math, 'random').mockReturnValue(0.25);
    const { result } = await home();
    await act(async () => result.current.loadMore());
    jest.spyOn(Math, 'random').mockReturnValue(0.75);
    await act(async () => result.current.refresh());
    await waitFor(() => expect(requests()).toHaveLength(3));
    expect(requests().map(r => r.seed)).toEqual([2 ** 29, 2 ** 29, 3 * 2 ** 29]);
  });

  it('does not read the store list without mixStores', async () => {
    const { result } = await renderHook(() => useSupabaseProductSearch('', EMPTY_FILTERS, { browseAll: true }));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(supabase.from).not.toHaveBeenCalled();
  });
});
