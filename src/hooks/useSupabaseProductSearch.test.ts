import { renderHook, waitFor, act } from '@testing-library/react-native';
import { useSupabaseProductSearch } from './useSupabaseProductSearch';
import { supabase } from '../lib/supabase';
import { EMPTY_FILTERS, SEARCH_PAGE_SIZE } from '../utils/searchFilters';

const rpc = supabase.rpc as jest.Mock;

const row = (n: number) => ({
  id: n,
  rank: 2 - n / 1000,
  store: 'zara',
  item_name: `Item ${n}`,
  item_image_link: `https://img/${n}.jpg`,
  item_image_links: [`https://img/${n}.jpg`],
  item_link: `https://shop/${n}`,
  price_text: `$${n}`,
  price: n,
  original_price: n + 10,
  on_sale: true,
  color_name: 'Red',
  style_group_id: `style-${n}`,
  tags: [],
});

const page = (from: number, count: number) => Array.from({ length: count }, (_, i) => row(from + i));

const facetRows = [
  { facet: 'store', value: 'zara', n: 9 },
  { facet: 'on_sale', value: 'true', n: 3 },
];

beforeEach(() => {
  rpc.mockReset();
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

const mockRpc = (pages: unknown[][], facets: unknown = { data: facetRows, error: null }) => {
  let i = 0;
  rpc.mockImplementation((name: string) => {
    if (name === 'search_catalog_facets') return Promise.resolve(facets);
    const data = pages[Math.min(i++, pages.length - 1)];
    return Promise.resolve(data instanceof Error ? { data: null, error: data } : { data, error: null });
  });
};

describe('useSupabaseProductSearch', () => {
  it('loads only the chip counts, no products, without a query or filters', async () => {
    mockRpc([page(1, 3)]);
    const { result } = await renderHook(() => useSupabaseProductSearch('  ', EMPTY_FILTERS));
    expect(result.current.active).toBe(false);
    expect(result.current.loading).toBe(false);
    await waitFor(() => expect(result.current.facets.store).toEqual([{ value: 'zara', count: 9 }]));
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith('search_catalog_facets', expect.objectContaining({ q: '' }));
    expect(result.current.data).toEqual([]);
  });

  it('shows products before the chip counts arrive', async () => {
    rpc.mockImplementation((name: string) =>
      name === 'search_catalog_facets' ? new Promise(() => {}) : Promise.resolve({ data: page(1, 2), error: null })
    );
    const { result } = await renderHook(() => useSupabaseProductSearch('dress', EMPTY_FILTERS));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.data).toHaveLength(2);
    expect(result.current.facets.store).toEqual([]);
  });

  it('drops a response that arrives while new typed text is still in its debounce', async () => {
    let resolveOld: (v: unknown) => void = () => {};
    rpc.mockImplementation((name: string, args: { q: string }) => {
      if (name === 'search_catalog_facets') return Promise.resolve({ data: [], error: null });
      if (args.q === 'dress') return new Promise(res => { resolveOld = res; });
      return Promise.resolve({ data: page(70, 1), error: null });
    });
    const { result, rerender } = await renderHook(
      ({ q }: { q: string }) => useSupabaseProductSearch(q, EMPTY_FILTERS),
      { initialProps: { q: 'dress' } }
    );
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('search_catalog', expect.objectContaining({ q: 'dress' })));
    await rerender({ q: 'skirt' });
    // The old request answers before the 300 ms timer of the new text fires.
    await act(async () => resolveOld({ data: page(1, 3), error: null }));
    expect(result.current.data).toEqual([]);
    expect(result.current.loading).toBe(true);
    await waitFor(() => expect(result.current.data.map(p => p.item_name)).toEqual(['Item 70']));
  });

  it('calls search_catalog with the filters and returns normalized products and facets', async () => {
    mockRpc([page(1, 3)]);
    const filters = { ...EMPTY_FILTERS, stores: ['zara'], gender: 'womens', category: 'tops', colours: ['red'], priceMin: 25, priceMax: 50, onSale: true };
    const { result } = await renderHook(() => useSupabaseProductSearch('dress', filters));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(rpc).toHaveBeenCalledWith('search_catalog', {
      q: 'dress',
      stores: ['zara'],
      gender: 'womens',
      category: 'tops',
      colours: ['red'],
      price_min: 25,
      price_max: 50,
      only_on_sale: true,
      page_size: SEARCH_PAGE_SIZE,
    });
    expect(rpc).toHaveBeenCalledWith('search_catalog_facets', expect.objectContaining({ q: 'dress', gender: 'womens' }));
    expect(result.current.data.map(p => p.item_name)).toEqual(['Item 1', 'Item 2', 'Item 3']);
    expect(result.current.data[0]).toMatchObject({ original_price: '$11', on_sale: true, color_name: 'Red', style_group_id: 'style-1' });
    expect(result.current.facets.store).toEqual([{ value: 'zara', count: 9 }]);
    expect(result.current.facets.onSale).toBe(3);
    expect(result.current.hasMore).toBe(false);
    expect(result.current.error).toBeNull();
  });

  it('browses with filters when the query is empty', async () => {
    mockRpc([page(1, 2)]);
    const { result } = await renderHook(() => useSupabaseProductSearch('', { ...EMPTY_FILTERS, onSale: true }));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(rpc).toHaveBeenCalledWith('search_catalog', expect.objectContaining({ q: '', only_on_sale: true }));
    expect(result.current.data).toHaveLength(2);
  });

  it('pages with the rank and id of the last row', async () => {
    const first = page(1, SEARCH_PAGE_SIZE);
    const second = page(SEARCH_PAGE_SIZE + 1, 5);
    mockRpc([first, second]);
    const { result } = await renderHook(() => useSupabaseProductSearch('dress', EMPTY_FILTERS));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.hasMore).toBe(true);

    await act(async () => {
      await result.current.loadMore();
    });
    const last = first[first.length - 1];
    expect(rpc).toHaveBeenLastCalledWith(
      'search_catalog',
      expect.objectContaining({ cursor_rank: last.rank, cursor_id: last.id })
    );
    expect(result.current.data).toHaveLength(SEARCH_PAGE_SIZE + 5);
    expect(result.current.hasMore).toBe(false);
  });

  it('does not ask for a page again while one is loading', async () => {
    mockRpc([page(1, SEARCH_PAGE_SIZE), page(100, 1)]);
    const { result } = await renderHook(() => useSupabaseProductSearch('dress', EMPTY_FILTERS));
    await waitFor(() => expect(result.current.loading).toBe(false));
    const before = rpc.mock.calls.length;
    await act(async () => {
      await Promise.all([result.current.loadMore(), result.current.loadMore()]);
    });
    expect(rpc.mock.calls.length - before).toBe(1);
  });

  const failedSecondPage = async () => {
    mockRpc([page(1, SEARCH_PAGE_SIZE), new Error('boom') as unknown as unknown[], page(SEARCH_PAGE_SIZE + 1, 5)]);
    const view = await renderHook(({ q }: { q: string }) => useSupabaseProductSearch(q, EMPTY_FILTERS), {
      initialProps: { q: 'dress' },
    });
    await waitFor(() => expect(view.result.current.loading).toBe(false));
    await act(async () => view.result.current.loadMore());
    return view;
  };
  const productCalls = () => rpc.mock.calls.filter(c => c[0] === 'search_catalog');

  it('keeps the list after a failed page and does not ask again on its own', async () => {
    const { result } = await failedSecondPage();
    expect(result.current.moreFailed).toBe(true);
    expect(result.current.hasMore).toBe(true);
    expect(result.current.error).toBeNull();
    expect(result.current.data).toHaveLength(SEARCH_PAGE_SIZE);
    await act(async () => result.current.loadMore());
    expect(productCalls()).toHaveLength(2);
  });

  it('asks for the same page on retry and appends it', async () => {
    const { result } = await failedSecondPage();
    await act(async () => result.current.retryMore());
    expect(productCalls()[2][1]).toEqual(productCalls()[1][1]);
    expect(result.current.moreFailed).toBe(false);
    expect(result.current.data.map(p => p.item_name)).toEqual(page(1, SEARCH_PAGE_SIZE + 5).map(r => r.item_name));
  });

  it('keeps the message when the retry fails too', async () => {
    const { result } = await failedSecondPage();
    mockRpc([new Error('still') as unknown as unknown[]]);
    await act(async () => result.current.retryMore());
    expect(result.current.moreFailed).toBe(true);
    expect(result.current.loadingMore).toBe(false);
    expect(result.current.data).toHaveLength(SEARCH_PAGE_SIZE);
  });

  it('drops the message and a late retry answer on a new search', async () => {
    const view = await failedSecondPage();
    let release: () => void = () => {};
    rpc.mockImplementation((name: string, args: { q: string }) => {
      if (name === 'search_catalog_facets') return Promise.resolve({ data: [], error: null });
      if (args.q === 'dress') return new Promise(done => (release = () => done({ data: page(200, 3), error: null })));
      return Promise.resolve({ data: page(70, 1), error: null });
    });
    await act(async () => {
      void view.result.current.retryMore();
    });
    await view.rerender({ q: 'skirt' });
    expect(view.result.current.moreFailed).toBe(false);
    await act(async () => release());
    await waitFor(() => expect(view.result.current.data.map(p => p.item_name)).toEqual(['Item 70']));
    expect(view.result.current.moreFailed).toBe(false);
    expect(view.result.current.loadingMore).toBe(false);
  });

  it('shows an error and no products when the RPC fails', async () => {
    mockRpc([new Error('boom') as unknown as unknown[]]);
    const { result } = await renderHook(() => useSupabaseProductSearch('dress', EMPTY_FILTERS));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBeTruthy();
    expect(result.current.data).toEqual([]);
  });

  it('still shows products when only the facet counts fail', async () => {
    mockRpc([page(1, 2)], { data: null, error: { message: 'facets down' } });
    const { result } = await renderHook(() => useSupabaseProductSearch('dress', EMPTY_FILTERS));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBeNull();
    expect(result.current.data).toHaveLength(2);
    expect(result.current.facets.store).toEqual([]);
  });

  it('ignores a stale response when the query changes', async () => {
    let resolveSlow: (v: unknown) => void = () => {};
    rpc.mockImplementation((name: string, args: { q: string }) => {
      if (name === 'search_catalog_facets') return Promise.resolve({ data: [], error: null });
      if (args.q === 'slow') return new Promise(res => { resolveSlow = res; });
      return Promise.resolve({ data: page(50, 1), error: null });
    });
    const { result, rerender } = await renderHook(({ q }: { q: string }) => useSupabaseProductSearch(q, EMPTY_FILTERS), {
      initialProps: { q: 'slow' },
    });
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('search_catalog', expect.objectContaining({ q: 'slow' })));
    await rerender({ q: 'fast' });
    await waitFor(() => expect(result.current.data.map(p => p.item_name)).toEqual(['Item 50']));
    await act(async () => resolveSlow({ data: page(1, 3), error: null }));
    expect(result.current.data.map(p => p.item_name)).toEqual(['Item 50']);
  });
});

describe('useSupabaseProductSearch options', () => {
  const store = (n: number, s: string) => ({ ...row(n), store: s });

  it('browseAll loads products with no query and no filters', async () => {
    mockRpc([page(1, 3)]);
    const { result } = await renderHook(() => useSupabaseProductSearch('', EMPTY_FILTERS, { browseAll: true }));
    expect(result.current.active).toBe(true);
    await waitFor(() => expect(result.current.data).toHaveLength(3));
  });

  it('enabled: false makes no product request', async () => {
    mockRpc([page(1, 3)]);
    const { result } = await renderHook(() =>
      useSupabaseProductSearch('', { ...EMPTY_FILTERS, gender: 'mens' }, { browseAll: true, enabled: false })
    );
    await waitFor(() => expect(result.current.facets.store).toHaveLength(1));
    expect(result.current.active).toBe(false);
    expect(rpc.mock.calls.filter(c => c[0] === 'search_catalog')).toHaveLength(0);
  });

  it('mixStores keeps every product but breaks long runs from one store', async () => {
    const rows = [1, 2, 3, 4, 5, 6].map(n => store(n, 'a')).concat([7, 8, 9].map(n => store(n, 'b')));
    mockRpc([rows]);
    const { result } = await renderHook(() =>
      useSupabaseProductSearch('', EMPTY_FILTERS, { browseAll: true, mixStores: true })
    );
    await waitFor(() => expect(result.current.data).toHaveLength(9));
    let run = 1;
    let longest = 1;
    const d = result.current.data;
    for (let i = 1; i < d.length; i++) {
      run = d[i].store === d[i - 1].store ? run + 1 : 1;
      longest = Math.max(longest, run);
    }
    expect(longest).toBeLessThanOrEqual(2);
    expect(d.map(p => p.item_name).sort()).toEqual(rows.map(r => r.item_name).sort());
  });

  it('refresh runs the search again and keeps the list while it loads', async () => {
    mockRpc([page(1, 2), page(10, 2)]);
    const { result } = await renderHook(() => useSupabaseProductSearch('', EMPTY_FILTERS, { browseAll: true }));
    await waitFor(() => expect(result.current.data).toHaveLength(2));
    await act(async () => result.current.refresh());
    expect(result.current.loading).toBe(false);
    await waitFor(() => expect(result.current.data[0].item_name).toBe('Item 10'));
    expect(result.current.refreshing).toBe(false);
  });

  it('retry after an error loads again', async () => {
    mockRpc([new Error('boom') as unknown as unknown[], page(1, 2)]);
    const { result } = await renderHook(() => useSupabaseProductSearch('', EMPTY_FILTERS, { browseAll: true }));
    await waitFor(() => expect(result.current.error).not.toBeNull());
    await act(async () => result.current.retry());
    await waitFor(() => expect(result.current.data).toHaveLength(2));
    expect(result.current.error).toBeNull();
  });
});
