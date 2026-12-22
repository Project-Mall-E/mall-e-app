import { useState } from 'react';
import { renderHook, waitFor, act } from '@testing-library/react-native';
import { useExploreProducts, EXPLORE_STORE_PAGE_SIZE } from './useExploreProducts';
import { supabase } from '../lib/supabase';

/** `old` has no product in the newest rows of the catalog: every id of `big` is higher. */
const CATALOG: Record<string, number[]> = {
  big: Array.from({ length: 700 }, (_, i) => 10000 - i),
  old: Array.from({ length: EXPLORE_STORE_PAGE_SIZE + 5 }, (_, i) => 100 - i),
  small: [3, 2, 1],
};

type Args = { stores: string[] | null; page_size: number; cursor_id?: number };

const answer = ({ stores, page_size, cursor_id }: Args) => {
  const data = Object.entries(CATALOG)
    .filter(([store]) => stores === null || stores.includes(store))
    .flatMap(([store, ids]) => ids.map(id => ({ store, id })))
    .filter(row => cursor_id === undefined || row.id < cursor_id)
    .sort((a, b) => b.id - a.id)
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

let storeNames: string[] = [];
let storesFail = false;
const rpc = supabase.rpc as jest.Mock;

beforeEach(() => {
  storeNames = Object.keys(CATALOG);
  storesFail = false;
  rpc.mockReset().mockImplementation((_name: string, args: Args) => answer(args));
  (supabase.from as jest.Mock).mockReturnValue({
    select: () =>
      Promise.resolve(
        storesFail ? { data: null, error: new Error('offline') } : { data: storeNames.map(name => ({ name })), error: null }
      ),
  });
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

const count = (list: { store: string }[], store: string) => list.filter(p => p.store === store).length;

const longestRun = (list: { store: string }[]) => {
  let run = 0;
  let longest = 0;
  list.forEach((p, i) => {
    run = i > 0 && list[i - 1].store === p.store ? run + 1 : 1;
    longest = Math.max(longest, run);
  });
  return longest;
};

const load = async (selected: string[] = []) => {
  const view = await renderHook((stores: string[]) => useExploreProducts(stores), { initialProps: selected });
  await waitFor(() => expect(view.result.current.loading).toBe(false));
  return view;
};

describe('useExploreProducts', () => {
  it('shows every store, also one with nothing in the newest rows', async () => {
    const { result } = await load();
    expect(count(result.current.products, 'big')).toBe(EXPLORE_STORE_PAGE_SIZE);
    expect(count(result.current.products, 'old')).toBe(EXPLORE_STORE_PAGE_SIZE);
    expect(count(result.current.products, 'small')).toBe(3);
    expect(result.current.hasMore).toBe(true);
  });

  it('asks the database for the selected store only, when it is not in the newest 500', async () => {
    const view = await load();
    rpc.mockClear();
    await view.rerender(['old']);
    await waitFor(() => expect(view.result.current.loading).toBe(false));
    expect(rpc.mock.calls.map(c => c[1].stores)).toEqual([['old']]);
    expect(view.result.current.products).toHaveLength(EXPLORE_STORE_PAGE_SIZE);
    expect(count(view.result.current.products, 'old')).toBe(EXPLORE_STORE_PAGE_SIZE);
  });

  it('loads the next page of each store that has more, without moving the rows on screen', async () => {
    const { result } = await load();
    const before = result.current.products.map(p => p.item_link);
    rpc.mockClear();
    await act(async () => {
      await result.current.loadMore();
    });
    // `small` is finished, so it is not asked again.
    expect(rpc.mock.calls.map(c => c[1].stores[0]).sort()).toEqual(['big', 'old']);
    expect(result.current.products.slice(0, before.length).map(p => p.item_link)).toEqual(before);
    expect(count(result.current.products, 'big')).toBe(2 * EXPLORE_STORE_PAGE_SIZE);
    expect(count(result.current.products, 'old')).toBe(EXPLORE_STORE_PAGE_SIZE + 5);
    expect(new Set(result.current.products.map(p => p.item_link)).size).toBe(result.current.products.length);
  });

  it('mixes several selected stores and never shows more than two in a row while others are left', async () => {
    const { result } = await load(['big', 'old']);
    expect(count(result.current.products, 'big')).toBe(EXPLORE_STORE_PAGE_SIZE);
    expect(count(result.current.products, 'old')).toBe(EXPLORE_STORE_PAGE_SIZE);
    expect(longestRun(result.current.products)).toBeLessThanOrEqual(2);
  });

  it('gives a different order after a refresh', async () => {
    const { result } = await load(['big', 'old']);
    const before = result.current.products.map(p => p.item_link);
    await act(async () => result.current.refresh());
    await waitFor(() => expect(result.current.refreshing).toBe(false));
    const after = result.current.products.map(p => p.item_link);
    expect([...after].sort()).toEqual([...before].sort());
    expect(after).not.toEqual(before);
  });

  it('has no next page when every store is finished', async () => {
    const { result } = await load(['small']);
    expect(result.current.hasMore).toBe(false);
    await act(async () => {
      await result.current.loadMore();
    });
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it('asks a store again when its request failed and others answered', async () => {
    rpc.mockImplementation((_name: string, args: Args) =>
      args.stores?.[0] === 'old' ? Promise.resolve({ data: null, error: new Error('timeout') }) : answer(args)
    );
    const { result } = await load();
    expect(count(result.current.products, 'old')).toBe(0);
    expect(count(result.current.products, 'big')).toBe(EXPLORE_STORE_PAGE_SIZE);
    rpc.mockImplementation((_name: string, args: Args) => answer(args));
    await act(async () => {
      await result.current.loadMore();
    });
    expect(count(result.current.products, 'old')).toBe(EXPLORE_STORE_PAGE_SIZE);
  });

  it('stops asking when every request fails', async () => {
    rpc.mockImplementation(() => Promise.resolve({ data: null, error: new Error('offline') }));
    const { result } = await load();
    expect(result.current.products).toEqual([]);
    expect(result.current.hasMore).toBe(false);
    expect(result.current.failed).toBe(true);
  });

  it('reports a failure when one store fails and the others have no products', async () => {
    rpc.mockImplementation((_name: string, args: Args) =>
      args.stores?.[0] === 'old'
        ? Promise.resolve({ data: null, error: new Error('timeout') })
        : Promise.resolve({ data: [], error: null })
    );
    const { result } = await load(['old', 'small']);
    expect(result.current.products).toEqual([]);
    expect(result.current.failed).toBe(true);
  });

  it('clears the failure when a retry gets an answer', async () => {
    rpc.mockImplementation(() => Promise.resolve({ data: null, error: new Error('offline') }));
    const { result } = await load();
    rpc.mockImplementation((_name: string, args: Args) => answer(args));
    await act(async () => result.current.refresh());
    await waitFor(() => expect(result.current.refreshing).toBe(false));
    expect(result.current.failed).toBe(false);
    expect(result.current.products.length).toBeGreaterThan(0);
  });

  it('is loading from the first render of a new selection', async () => {
    const seen: { selected: string; loading: boolean; count: number }[] = [];
    const view = await renderHook(
      (selected: string[]) => {
        const value = useExploreProducts(selected);
        seen.push({ selected: selected.join(), loading: value.loading, count: value.products.length });
        return value;
      },
      { initialProps: ['nothing'] }
    );
    await waitFor(() => expect(view.result.current.loading).toBe(false));
    seen.length = 0;
    await view.rerender(['small']);
    await waitFor(() => expect(view.result.current.loading).toBe(false));
    // No render may look like a finished load with no products.
    expect(seen.filter(r => !r.loading && r.count === 0)).toEqual([]);
  });

  it('does not stay loading when a filter of every store is cleared', async () => {
    const view = await load(Object.keys(CATALOG));
    await view.rerender([]);
    expect(view.result.current.loading).toBe(false);
  });

  it('still shows products when the store list does not load', async () => {
    storesFail = true;
    const { result } = await load();
    expect(rpc.mock.calls.map(c => c[1].stores)).toEqual([null]);
    expect(result.current.products).toHaveLength(EXPLORE_STORE_PAGE_SIZE);
  });

  it('refresh keeps the list on screen and reads it again from the start', async () => {
    const { result } = await load(['old']);
    await act(async () => {
      await result.current.loadMore();
    });
    rpc.mockClear();
    let release: () => void = () => {};
    rpc.mockImplementation((_name: string, args: Args) => new Promise(done => (release = () => done(answer(args)))));
    await act(async () => result.current.refresh());
    expect(result.current.refreshing).toBe(true);
    expect(result.current.products).toHaveLength(EXPLORE_STORE_PAGE_SIZE + 5);
    await act(async () => release());
    await waitFor(() => expect(result.current.refreshing).toBe(false));
    expect(rpc.mock.calls[0][1].cursor_id).toBeUndefined();
    expect(result.current.products).toHaveLength(EXPLORE_STORE_PAGE_SIZE);
  });

  it('keeps the list and its next page when a refresh gets no answer', async () => {
    const { result } = await load(['old']);
    rpc.mockImplementation(() => Promise.resolve({ data: null, error: new Error('offline') }));
    await act(async () => result.current.refresh());
    await waitFor(() => expect(result.current.refreshing).toBe(false));
    expect(result.current.products).toHaveLength(EXPLORE_STORE_PAGE_SIZE);
    expect(result.current.hasMore).toBe(true);
  });

  it('does not keep one store on screen when a failed refresh also cleared the filter', async () => {
    const { result } = await renderHook(() => {
      const [selected, setSelected] = useState(['old']);
      return { ...useExploreProducts(selected), setSelected };
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    rpc.mockImplementation(() => Promise.resolve({ data: null, error: new Error('offline') }));
    // The screen does both in one press.
    await act(async () => {
      result.current.setSelected([]);
      result.current.refresh();
    });
    await waitFor(() => expect(result.current.refreshing).toBe(false));
    expect(result.current.products).toEqual([]);
    expect(result.current.hasMore).toBe(false);
  });

  it('clears the list when another store is picked while a refresh is pending', async () => {
    const view = await load(['old']);
    rpc.mockImplementation(() => new Promise(() => {}));
    await act(async () => view.result.current.refresh());
    await view.rerender(['small']);
    expect(view.result.current.products).toEqual([]);
  });

  it('keeps the list on screen while a refresh also loads the missing store list', async () => {
    storesFail = true;
    const { result } = await load();
    storesFail = false;
    rpc.mockImplementation(() => new Promise(() => {}));
    await act(async () => result.current.refresh());
    await waitFor(() => expect(rpc.mock.calls.some(c => c[1].stores?.[0] === 'old')).toBe(true));
    expect(result.current.products).toHaveLength(EXPLORE_STORE_PAGE_SIZE);
  });

  it('drops a page that was still loading when the selection changed', async () => {
    let release: () => void = () => {};
    const view = await load(['big']);
    rpc.mockImplementationOnce((_name: string, args: Args) => new Promise(done => (release = () => done(answer(args)))));
    await act(async () => {
      void view.result.current.loadMore();
    });
    await view.rerender(['small']);
    await waitFor(() => expect(view.result.current.loading).toBe(false));
    await act(async () => release());
    expect(count(view.result.current.products, 'big')).toBe(0);
    expect(view.result.current.products).toHaveLength(3);
  });
});
