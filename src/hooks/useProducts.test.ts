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

/** Every asked store answers with `page_size` rows; `run` tells one load from the next. */
const answer = (run = 0) =>
  rpc.mockImplementation((_name: string, args: { stores: string[] | null; page_size: number }) => {
    return Promise.resolve({
      data: (args.stores ?? ['Any']).flatMap(store =>
        Array.from({ length: args.page_size }, (_, i) => row(store, run * 1000 + i + 1))
      ),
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
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it('asks once, for a share of the pool per store of the pool when turned on, and not again on return', async () => {
    const view = await render(false);
    await view.rerender({ enabled: true, stores: STORES });
    await waitFor(() => expect(view.result.current.loading).toBe(false));
    expect(rpc.mock.calls.map(c => [c[0], c[1].stores, c[1].page_size])).toEqual([
      ['shuffled_products_by_store', STORES, 50],
    ]);
    expect(view.result.current.products).toHaveLength(DISCOVERY_POOL_SIZE);

    await view.rerender({ enabled: false, stores: STORES });
    await view.rerender({ enabled: true, stores: STORES });
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(view.result.current.products).toHaveLength(DISCOVERY_POOL_SIZE);
  });

  it('never asks for more than the pool size, and mixes the stores', async () => {
    const stores = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
    const { result } = await render(true, stores);
    await waitFor(() => expect(result.current.loading).toBe(false));
    const asked = rpc.mock.calls.reduce((sum, c) => sum + c[1].page_size * c[1].stores.length, 0);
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
    expect(rpc).toHaveBeenCalledTimes(2);
    expect(result.current.products.every(p => Number(p.item_link.split('/').pop()) > 1000)).toBe(true);
  });

  it('tries again on the next visit when the request failed', async () => {
    rpc.mockImplementation(() => Promise.reject(new Error('offline')));
    const view = await render(true);
    await waitFor(() => expect(view.result.current.loading).toBe(false));
    expect(view.result.current.products).toHaveLength(0);

    answer();
    await view.rerender({ enabled: false, stores: STORES });
    await view.rerender({ enabled: true, stores: STORES });
    await waitFor(() => expect(view.result.current.products).toHaveLength(DISCOVERY_POOL_SIZE));
  });

  const offline = () => rpc.mockImplementationOnce(() => Promise.reject(new Error('offline')));

  it('keeps the products in the same order when a refresh fails', async () => {
    const view = await render(true);
    await waitFor(() => expect(view.result.current.loading).toBe(false));
    const before = view.result.current.products.map(p => p.item_link);
    offline();
    let outcome: string | undefined;
    await act(async () => {
      outcome = await view.result.current.refreshProducts();
    });
    expect(outcome).toBe('failed');
    expect(view.result.current.failed).toBe(true);
    expect(view.result.current.products.map(p => p.item_link)).toEqual(before);

    // The next visit to the rows still tries again.
    await view.rerender({ enabled: false, stores: STORES });
    await view.rerender({ enabled: true, stores: STORES });
    await waitFor(() => expect(view.result.current.failed).toBe(false));
    expect(rpc).toHaveBeenCalledTimes(3);
  });

  it('reports a failed first load, and loads again while showing that it does', async () => {
    offline();
    const { result } = await render(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.failed).toBe(true);

    let release = () => {};
    rpc.mockImplementationOnce(
      () => new Promise(resolve => (release = () => resolve({ data: [row('Gap', 1)], error: null })))
    );
    let pending: Promise<string> | undefined;
    await act(async () => {
      pending = result.current.refreshProducts();
    });
    expect(result.current.loading).toBe(true);
    await act(async () => {
      release();
      expect(await pending).toBe('loaded');
    });
    expect(result.current.failed).toBe(false);
    expect(result.current.products).toHaveLength(1);
  });

  it('does not report a failure when the server answers with no products', async () => {
    rpc.mockImplementation(() => Promise.resolve({ data: [], error: null }));
    const { result } = await render(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.failed).toBe(false);
    expect(result.current.products).toHaveLength(0);
  });

  it('drops a failure that arrives after a newer answer', async () => {
    const { result } = await render(true);
    await waitFor(() => expect(result.current.loading).toBe(false));
    let fail = () => {};
    rpc.mockImplementationOnce(() => new Promise((_resolve, reject) => (fail = () => reject(new Error('slow')))));
    let older: Promise<string> | undefined;
    await act(async () => {
      older = result.current.refreshProducts();
    });
    answer(1);
    await act(async () => {
      await result.current.refreshProducts();
    });
    await act(async () => {
      fail();
      expect(await older).toBe('dropped');
    });
    expect(result.current.failed).toBe(false);
    expect(result.current.products.every(p => Number(p.item_link.split('/').pop()) > 1000)).toBe(true);
  });
});
