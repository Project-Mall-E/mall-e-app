import { useState } from 'react';
import { renderHook, waitFor, act } from '@testing-library/react-native';
import { useExploreProducts, EXPLORE_STORE_PAGE_SIZE } from './useExploreProducts';
import { supabase } from '../lib/supabase';
import { FeedArgs as Args, shuffledByStore } from '../testUtils/shuffledByStore';

/** `old` has no product in the newest rows of the catalog: every id of `big` is higher. */
const CATALOG: Record<string, number[]> = {
  big: Array.from({ length: 700 }, (_, i) => 10000 - i),
  old: Array.from({ length: EXPLORE_STORE_PAGE_SIZE + 5 }, (_, i) => 100 - i),
  small: [3, 2, 1],
};

const answer = (args: Args) => shuffledByStore(CATALOG, args);
const offline = () => Promise.resolve({ data: null, error: new Error('offline') });

const rpc = supabase.rpc as jest.Mock;
const sent = () => rpc.mock.calls.map(c => c[1] as Args);

beforeEach(() => {
  rpc.mockReset().mockImplementation((_name: string, args: Args) => answer(args));
  (supabase.from as jest.Mock).mockClear();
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

  it('asks for every store in one request and does not read the store list', async () => {
    await load();
    expect(rpc.mock.calls.map(c => c[0])).toEqual(['shuffled_products_by_store']);
    expect(sent()[0]).toMatchObject({ stores: null, cursors: null, page_size: EXPLORE_STORE_PAGE_SIZE });
    expect(supabase.from).not.toHaveBeenCalled();
  });

  it('asks the database for the selected store only', async () => {
    const view = await load();
    rpc.mockClear();
    await view.rerender(['old']);
    await waitFor(() => expect(view.result.current.loading).toBe(false));
    expect(sent().map(args => args.stores)).toEqual([['old']]);
    expect(view.result.current.products).toHaveLength(EXPLORE_STORE_PAGE_SIZE);
    expect(count(view.result.current.products, 'old')).toBe(EXPLORE_STORE_PAGE_SIZE);
  });

  it('loads the next page in one request, without moving the rows on screen', async () => {
    const { result } = await load();
    const before = result.current.products.map(p => p.item_link);
    rpc.mockClear();
    await act(async () => {
      await result.current.loadMore();
    });
    // `small` is finished, so it is not asked again.
    expect(sent().map(args => args.stores)).toEqual([['big', 'old']]);
    expect(result.current.products.slice(0, before.length).map(p => p.item_link)).toEqual(before);
    expect(count(result.current.products, 'big')).toBe(2 * EXPLORE_STORE_PAGE_SIZE);
    expect(count(result.current.products, 'old')).toBe(EXPLORE_STORE_PAGE_SIZE + 5);
    expect(new Set(result.current.products.map(p => p.item_link)).size).toBe(result.current.products.length);
  });

  it('keeps the products on screen when the next page fails', async () => {
    const { result } = await load();
    const before = result.current.products.map(p => p.item_link);
    rpc.mockImplementation(offline);
    await act(async () => {
      await result.current.loadMore();
    });
    expect(result.current.products.map(p => p.item_link)).toEqual(before);
    // The server still has more: a failed page is not the end of the feed.
    expect(result.current.hasMore).toBe(true);
    expect(result.current.moreFailed).toBe(true);
    expect(result.current.failed).toBe(false);
  });

  it('does not repeat a failed page when the end is reached again', async () => {
    const { result } = await load();
    rpc.mockImplementation(offline);
    await act(async () => result.current.loadMore());
    rpc.mockClear();
    await act(async () => result.current.loadMore());
    expect(rpc).not.toHaveBeenCalled();
  });

  it('asks for the same page again on retry and appends it with nothing missing or twice', async () => {
    jest.spyOn(Math, 'random').mockReturnValue(0.25);
    const whole = await load(['old']);
    await act(async () => whole.result.current.loadMore());
    const expected = whole.result.current.products.map(p => p.item_link);

    const { result } = await load(['old']);
    rpc.mockClear();
    rpc.mockImplementation(offline);
    await act(async () => result.current.loadMore());
    rpc.mockImplementation((_name: string, args: Args) => answer(args));
    await act(async () => result.current.retryMore());
    expect(sent()[1]).toEqual(sent()[0]);
    expect(result.current.products.map(p => p.item_link)).toEqual(expected);
    expect(result.current.moreFailed).toBe(false);
    expect(result.current.hasMore).toBe(false);
  });

  it('keeps the message while a retry runs and after it fails', async () => {
    const { result } = await load(['old']);
    rpc.mockImplementation(offline);
    await act(async () => result.current.loadMore());
    let release: () => void = () => {};
    rpc.mockClear();
    rpc.mockImplementation(() => new Promise(done => (release = () => done({ data: null, error: new Error('offline') }))));
    await act(async () => {
      void result.current.retryMore();
      void result.current.retryMore();
    });
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(result.current.moreFailed).toBe(true);
    expect(result.current.loadingMore).toBe(true);
    await act(async () => release());
    expect(result.current.moreFailed).toBe(true);
    expect(result.current.loadingMore).toBe(false);
  });

  it('drops the message and a late retry answer when the stores change', async () => {
    const view = await load(['big']);
    rpc.mockImplementation(offline);
    await act(async () => view.result.current.loadMore());
    let release: () => void = () => {};
    rpc.mockImplementation((_name: string, args: Args) => answer(args));
    rpc.mockImplementationOnce((_name: string, args: Args) => new Promise(done => (release = () => done(answer(args)))));
    await act(async () => {
      void view.result.current.retryMore();
    });
    await view.rerender(['small']);
    await waitFor(() => expect(view.result.current.loading).toBe(false));
    await act(async () => release());
    expect(view.result.current.moreFailed).toBe(false);
    expect(view.result.current.loadingMore).toBe(false);
    expect(view.result.current.products).toHaveLength(3);
  });

  it('drops the message on refresh, and brings it back when the refresh gets no answer', async () => {
    const { result } = await load(['old']);
    rpc.mockImplementation(offline);
    await act(async () => result.current.loadMore());
    await act(async () => result.current.refresh());
    await waitFor(() => expect(result.current.refreshing).toBe(false));
    expect(result.current.moreFailed).toBe(true);
    rpc.mockImplementation((_name: string, args: Args) => answer(args));
    await act(async () => result.current.refresh());
    await waitFor(() => expect(result.current.refreshing).toBe(false));
    expect(result.current.moreFailed).toBe(false);
  });

  it('mixes several selected stores and never shows more than two in a row while others are left', async () => {
    const { result } = await load(['big', 'old']);
    expect(count(result.current.products, 'big')).toBe(EXPLORE_STORE_PAGE_SIZE);
    expect(count(result.current.products, 'old')).toBe(EXPLORE_STORE_PAGE_SIZE);
    expect(longestRun(result.current.products)).toBeLessThanOrEqual(2);
  });

  it('shows different products after a refresh', async () => {
    jest.spyOn(Math, 'random').mockReturnValue(0.25);
    const { result } = await load(['big', 'old']);
    const before = result.current.products.map(p => p.item_link);
    jest.spyOn(Math, 'random').mockReturnValue(0.75);
    await act(async () => result.current.refresh());
    await waitFor(() => expect(result.current.refreshing).toBe(false));
    const after = result.current.products.map(p => p.item_link);
    expect([...after].sort()).not.toEqual([...before].sort());
  });

  it('has no next page when every store is finished', async () => {
    const { result } = await load(['small']);
    expect(result.current.hasMore).toBe(false);
    await act(async () => {
      await result.current.loadMore();
    });
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it('reports a failure when the request fails, and stops asking', async () => {
    rpc.mockImplementation(offline);
    const { result } = await load();
    expect(result.current.products).toEqual([]);
    expect(result.current.hasMore).toBe(false);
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

  it('loads again with no store list when a filter of every store is cleared', async () => {
    const view = await load(Object.keys(CATALOG));
    rpc.mockClear();
    await view.rerender([]);
    await waitFor(() => expect(view.result.current.loading).toBe(false));
    expect(sent().map(args => args.stores)).toEqual([null]);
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
    expect(sent()[0].cursors).toBeNull();
    expect(result.current.products).toHaveLength(EXPLORE_STORE_PAGE_SIZE);
  });

  it('keeps the list and its next page when a refresh gets no answer', async () => {
    const { result } = await load(['old']);
    rpc.mockImplementation(offline);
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
