import { renderHook, waitFor, act } from '@testing-library/react-native';
import { useSupabaseProductSearch } from './useSupabaseProductSearch';
import { supabase } from '../lib/supabase';
import { EMPTY_FILTERS, SEARCH_PAGE_SIZE, SearchFilters } from '../utils/searchFilters';

const ids = (from: number, count: number) => Array.from({ length: count }, (_, i) => from - i);

/** The newest rows of the whole catalog, far more than a page, are all from `a`. */
const CATALOG: Record<string, number[]> = { a: ids(10000, 100), b: ids(500, 50), c: ids(100, 25) };

type Args = { q: string; stores: string[] | null; page_size: number; cursor_id?: number };

const answer = ({ stores, page_size, cursor_id }: Args) => {
  const data = Object.entries(CATALOG)
    .filter(([store]) => stores === null || stores.includes(store))
    .flatMap(([store, list]) => list.map(id => ({ store, id })))
    .filter(row => cursor_id === undefined || row.id < cursor_id)
    .sort((x, y) => y.id - x.id)
    .slice(0, page_size)
    .map(({ store, id }) => ({
      id,
      rank: 0,
      store,
      item_name: `${store} ${id}`,
      item_image_link: `https://img/${id}.jpg`,
      item_link: `https://shop/${id}`,
      price: id,
      tags: [],
    }));
  return Promise.resolve({ data, error: null });
};

const rpc = supabase.rpc as jest.Mock;
let storesFail = false;

/** Answers product requests with `respond`; the chip counts are empty. */
const serve = (respond: (args: Args) => unknown = answer) =>
  rpc.mockImplementation((name: string, args: Args) =>
    name === 'search_catalog_facets' ? Promise.resolve({ data: [], error: null }) : respond(args)
  );

const failing = (store: string) => (args: Args) =>
  args.stores?.[0] === store ? Promise.resolve({ data: null, error: new Error('timeout') }) : answer(args);

const offline = () => Promise.resolve({ data: null, error: new Error('offline') });

const requests = () => rpc.mock.calls.filter(c => c[0] === 'search_catalog').map(c => c[1] as Args);

beforeEach(() => {
  storesFail = false;
  rpc.mockReset();
  serve();
  (supabase.from as jest.Mock).mockReset().mockReturnValue({
    select: () =>
      Promise.resolve(
        storesFail
          ? { data: null, error: new Error('offline') }
          : { data: Object.keys(CATALOG).map(name => ({ name })), error: null }
      ),
  });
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

  it('asks every store when none is selected', async () => {
    const { result } = await home();
    expect(requests().map(r => r.stores)).toEqual([['a'], ['b'], ['c']]);
    expect(new Set(result.current.data.map(p => p.store))).toEqual(new Set(['a', 'b', 'c']));
  });

  it('sends every filter with each store request', async () => {
    await home({ stores: ['b', 'a'], gender: 'womens', category: 'tops', colours: ['red'], priceMin: 25, priceMax: 50, onSale: true });
    const shared = { q: '', gender: 'womens', category: 'tops', colours: ['red'], price_min: 25, price_max: 50, only_on_sale: true, page_size: 20 };
    expect(requests()).toEqual([{ ...shared, stores: ['a'] }, { ...shared, stores: ['b'] }]);
  });

  it('pages each store from its own cursor, without repeats or moved rows', async () => {
    const { result } = await home({ stores: ['a', 'b', 'c'] });
    const first = links(result.current.data);
    rpc.mockClear();
    await act(async () => result.current.loadMore());
    expect(requests().map(r => [r.stores?.[0], r.cursor_id])).toEqual([['a', 9981], ['b', 481], ['c', 81]]);
    expect(links(result.current.data).slice(0, first.length)).toEqual(first);
    expect(new Set(links(result.current.data)).size).toBe(result.current.data.length);
    expect(result.current.data).toHaveLength(60 + 20 + 20 + 5);
    // Also where the two pages join.
    expect(longestRun(result.current.data.slice(0, first.length + 3))).toBeLessThanOrEqual(2);
  });

  it('does not ask a finished store again, and ends when all are finished', async () => {
    const { result } = await home({ stores: ['b', 'c'] });
    await act(async () => result.current.loadMore());
    rpc.mockClear();
    await act(async () => result.current.loadMore());
    expect(requests().map(r => r.stores?.[0])).toEqual(['b']);
    expect(result.current.hasMore).toBe(false);
    expect(result.current.data).toHaveLength(75);
  });

  it('gives a single selected store a full page in one request', async () => {
    const { result } = await home({ stores: ['b'] });
    expect(requests()).toHaveLength(1);
    expect(requests()[0].page_size).toBe(SEARCH_PAGE_SIZE);
    expect(result.current.data).toHaveLength(SEARCH_PAGE_SIZE);
  });

  it('keeps one ranked request, in the order it answers, for a search with text', async () => {
    const { result } = await home({ stores: ['a', 'b'] }, 'dress');
    expect(requests().map(r => r.stores)).toEqual([['a', 'b']]);
    expect(links(result.current.data)).toEqual(ids(10000, SEARCH_PAGE_SIZE).map(id => `https://shop/${id}`));
  });

  it('shows the other stores when one fails, and asks for it again on the next page', async () => {
    serve(failing('b'));
    const { result } = await home();
    expect(count(result.current.data, 'a')).toBe(20);
    expect(count(result.current.data, 'b')).toBe(0);
    expect(result.current.error).toBeNull();
    serve();
    rpc.mockClear();
    await act(async () => result.current.loadMore());
    expect(requests().find(r => r.stores?.[0] === 'b')?.cursor_id).toBeUndefined();
    expect(count(result.current.data, 'b')).toBe(20);
  });

  it('shows an error when every store fails, and recovers on retry', async () => {
    serve(offline);
    const { result } = await home();
    expect(result.current.error?.message).toBe('offline');
    expect(result.current.hasMore).toBe(false);
    serve();
    await act(async () => result.current.retry());
    await waitFor(() => expect(result.current.data).toHaveLength(60));
    expect(result.current.error).toBeNull();
  });

  it('shows an error, not an empty list, when one store fails and the others have nothing', async () => {
    serve(args => (args.stores?.[0] === 'b' ? offline() : Promise.resolve({ data: [], error: null })));
    const { result } = await home();
    expect(result.current.error).not.toBeNull();
  });

  it('gives a different order on refresh and keeps the list while it loads', async () => {
    const { result } = await home();
    const before = links(result.current.data);
    await act(async () => result.current.refresh());
    expect(result.current.refreshing).toBe(true);
    expect(links(result.current.data)).toEqual(before);
    await waitFor(() => expect(result.current.refreshing).toBe(false));
    expect(links(result.current.data)).not.toEqual(before);
    expect([...links(result.current.data)].sort()).toEqual([...before].sort());
  });

  it('asks for everything when the store list fails, and loads the list again on refresh', async () => {
    storesFail = true;
    const { result } = await home();
    expect(requests().map(r => r.stores)).toEqual([null]);
    const before = links(result.current.data);
    storesFail = false;
    rpc.mockClear();
    await act(async () => result.current.refresh());
    await waitFor(() => expect(result.current.data).toHaveLength(60));
    expect(links(result.current.data)).not.toEqual(before);
    expect(result.current.loading).toBe(false);
    expect(requests().map(r => r.stores?.[0])).toEqual(['a', 'b', 'c']);
  });

  it('does not read the store list without mixStores', async () => {
    const { result } = await renderHook(() => useSupabaseProductSearch('', EMPTY_FILTERS, { browseAll: true }));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(supabase.from).not.toHaveBeenCalled();
  });
});
