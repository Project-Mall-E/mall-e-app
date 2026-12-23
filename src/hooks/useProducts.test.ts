import { renderHook, waitFor, act } from '@testing-library/react-native';
import { useProducts, DISCOVERY_POOL_SIZE } from './useProducts';
import { supabase } from '../lib/supabase';

const rpc = supabase.rpc as jest.Mock;
const STORES = ['Gap', 'Mango', 'Zara'];

const row = (store: string, n: number) => ({
  id: n,
  rank: 0,
  store,
  item_name: `${store} item ${n}`,
  item_image_link: `https://img/${store}/${n}.jpg`,
  item_image_links: [],
  item_link: `https://shop/${store}/${n}`,
  price_text: `$${n}`,
  price: n,
  tags: [],
});

/** Each store answers with `page_size` rows; `run` tells one load from the next. */
const answer = (run = 0) =>
  rpc.mockImplementation((_name: string, args: { stores: string[] | null; page_size: number }) => {
    const store = args.stores?.[0] ?? 'Any';
    return Promise.resolve({
      data: Array.from({ length: args.page_size }, (_, i) => row(store, run * 1000 + i + 1)),
      error: null,
    });
  });

const render = (enabled: boolean, stores: string[] | null = STORES) =>
  renderHook((props: { enabled: boolean; stores: string[] | null }) => useProducts(props), {
    initialProps: { enabled, stores },
  });

beforeEach(() => {
  rpc.mockReset();
  jest.spyOn(console, 'error').mockImplementation(() => {});
  answer();
});
afterEach(() => jest.restoreAllMocks());

describe('useProducts', () => {
  it('sends no request while disabled', async () => {
    const { result } = await render(false);
    expect(rpc).not.toHaveBeenCalled();
    expect(result.current.loading).toBe(true);
  });

  it('waits for the store list', async () => {
    const view = await render(true, null);
    expect(rpc).not.toHaveBeenCalled();
    await view.rerender({ enabled: true, stores: STORES });
    await waitFor(() => expect(view.result.current.loading).toBe(false));
    expect(rpc).toHaveBeenCalledTimes(STORES.length);
  });

  it('asks each store once for its share of the pool when turned on, and not again on return', async () => {
    const view = await render(false);
    await view.rerender({ enabled: true, stores: STORES });
    await waitFor(() => expect(view.result.current.loading).toBe(false));
    expect(rpc.mock.calls.map(c => c[1].stores)).toEqual(STORES.map(s => [s]));
    expect(rpc.mock.calls.every(c => c[0] === 'search_catalog' && c[1].page_size === 50)).toBe(true);
    expect(view.result.current.products).toHaveLength(DISCOVERY_POOL_SIZE);

    await view.rerender({ enabled: false, stores: STORES });
    await view.rerender({ enabled: true, stores: STORES });
    expect(rpc).toHaveBeenCalledTimes(STORES.length);
    expect(view.result.current.products).toHaveLength(DISCOVERY_POOL_SIZE);
  });

  it('never asks for more than the pool size, and mixes the stores', async () => {
    const stores = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
    const { result } = await render(true, stores);
    await waitFor(() => expect(result.current.loading).toBe(false));
    const asked = rpc.mock.calls.reduce((sum, c) => sum + c[1].page_size, 0);
    expect(asked).toBeLessThanOrEqual(DISCOVERY_POOL_SIZE);
    expect(new Set(result.current.products.slice(0, 28).map(p => p.store)).size).toBeGreaterThan(3);
  });

  it('refresh asks again and shows the new products', async () => {
    const { result } = await render(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    answer(1);
    await act(async () => {
      await result.current.refreshProducts();
    });
    expect(rpc).toHaveBeenCalledTimes(2 * STORES.length);
    expect(result.current.products.every(p => Number(p.item_link.split('/').pop()) > 1000)).toBe(true);
  });

  it('tries again on the next visit when no store answered', async () => {
    rpc.mockImplementation(() => Promise.reject(new Error('offline')));
    const view = await render(true);
    await waitFor(() => expect(view.result.current.loading).toBe(false));
    expect(view.result.current.products).toHaveLength(0);

    answer();
    await view.rerender({ enabled: false, stores: STORES });
    await view.rerender({ enabled: true, stores: STORES });
    await waitFor(() => expect(view.result.current.products).toHaveLength(DISCOVERY_POOL_SIZE));
  });
});
