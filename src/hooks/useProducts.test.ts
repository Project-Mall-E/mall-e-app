import { renderHook, waitFor, act } from '@testing-library/react-native';
import { useProducts, FEED_PAGE_SIZE } from './useProducts';
import { supabase } from '../lib/supabase';

const row = (n: number) => ({
  store: 'zara',
  item_name: `Item ${n}`,
  item_image_link: `https://img/${n}.jpg`,
  item_image_links: [],
  item_link: `https://shop/${n}`,
  price_text: `$${n}`,
  price: n,
  tags: [],
});
const mixedRow = (n: number, store: string) => ({ ...row(n), store });
const longestRun = (list: { store: string }[]) => {
  let best = 0;
  let run = 0;
  list.forEach((p, i) => {
    run = i > 0 && list[i - 1].store === p.store ? run + 1 : 1;
    best = Math.max(best, run);
  });
  return best;
};
const rows = (from: number, count: number) => Array.from({ length: count }, (_, i) => row(from + i));

const mockFeed = (pages: ({ data: unknown; error: unknown } | Error)[]) => {
  const range = jest.fn();
  pages.forEach(p => range.mockImplementationOnce(() => (p instanceof Error ? Promise.reject(p) : Promise.resolve(p))));
  const order2 = jest.fn(() => ({ range }));
  const order1 = jest.fn(() => ({ order: order2 }));
  const select = jest.fn(() => ({ order: order1 }));
  (supabase.from as jest.Mock).mockReturnValue({ select });
  return { range, order1, order2 };
};

beforeEach(() => jest.spyOn(console, 'error').mockImplementation(() => {}));
afterEach(() => jest.restoreAllMocks());

describe('useProducts store spread', () => {
  it('has no run over 2 on the first page or at the join after loadMore', async () => {
    const page = (from: number) =>
      Array.from({ length: FEED_PAGE_SIZE }, (_, i) => mixedRow(from + i, i % 5 < 3 ? 'big' : i % 5 === 3 ? 'x' : 'y'));
    mockFeed([
      { data: page(1), error: null },
      { data: page(FEED_PAGE_SIZE + 1), error: null },
    ]);
    const { result } = await renderHook(() => useProducts());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(longestRun(result.current.products)).toBeLessThanOrEqual(2);
    await act(async () => {
      await result.current.loadMore();
    });
    expect(result.current.products).toHaveLength(2 * FEED_PAGE_SIZE);
    expect(longestRun(result.current.products.slice(0, FEED_PAGE_SIZE + 40))).toBeLessThanOrEqual(2);
  });
});

describe('useProducts paging', () => {
  it('loads the first page with a stable order and a range', async () => {
    const { range, order1, order2 } = mockFeed([{ data: rows(1, 3), error: null }]);
    const { result } = await renderHook(() => useProducts());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(order1).toHaveBeenCalledWith('created_at', { ascending: false });
    expect(order2).toHaveBeenCalledWith('id', { ascending: false });
    expect(range).toHaveBeenCalledWith(0, FEED_PAGE_SIZE - 1);
    expect(result.current.products).toHaveLength(3);
    expect(result.current.hasMore).toBe(false);
  });

  it('appends the next page past the first page, so products beyond 1,000 can show', async () => {
    const { range } = mockFeed([
      { data: rows(1, FEED_PAGE_SIZE), error: null },
      { data: rows(FEED_PAGE_SIZE + 1, 2), error: null },
    ]);
    const { result } = await renderHook(() => useProducts());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.hasMore).toBe(true);
    const firstPage = result.current.products.map(p => p.item_link);

    await act(async () => {
      await result.current.loadMore();
    });
    expect(range).toHaveBeenLastCalledWith(FEED_PAGE_SIZE, 2 * FEED_PAGE_SIZE - 1);
    expect(result.current.products).toHaveLength(FEED_PAGE_SIZE + 2);
    // Rows already on screen keep their places; only the new page is shuffled.
    expect(result.current.products.slice(0, FEED_PAGE_SIZE).map(p => p.item_link)).toEqual(firstPage);
    expect(result.current.hasMore).toBe(false);
  });

  it('does nothing in loadMore when there is no next page', async () => {
    const { range } = mockFeed([{ data: rows(1, 2), error: null }]);
    const { result } = await renderHook(() => useProducts());
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => {
      await result.current.loadMore();
    });
    expect(range).toHaveBeenCalledTimes(1);
  });

  it('keeps the loaded products and stops paging when a later page fails', async () => {
    mockFeed([{ data: rows(1, FEED_PAGE_SIZE), error: null }, new Error('offline')]);
    const { result } = await renderHook(() => useProducts());
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => {
      await result.current.loadMore();
    });
    expect(result.current.products).toHaveLength(FEED_PAGE_SIZE);
    expect(result.current.hasMore).toBe(false);
    expect(result.current.loadingMore).toBe(false);
  });

  it('refresh restarts from the first page', async () => {
    const { range } = mockFeed([
      { data: rows(1, FEED_PAGE_SIZE), error: null },
      { data: rows(1, 2), error: null },
    ]);
    const { result } = await renderHook(() => useProducts());
    await waitFor(() => expect(result.current.loading).toBe(false));
    await act(async () => {
      await result.current.refreshProducts();
    });
    expect(range).toHaveBeenLastCalledWith(0, FEED_PAGE_SIZE - 1);
    expect(result.current.products).toHaveLength(2);
    expect(result.current.hasMore).toBe(false);
  });
});
