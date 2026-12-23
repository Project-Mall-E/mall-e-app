/** How many requests the search sends, and when. */
import { renderHook, act } from '@testing-library/react-native';
import { useSupabaseProductSearch } from './useSupabaseProductSearch';
import { supabase } from '../lib/supabase';
import { EMPTY_FILTERS, SearchFilters } from '../utils/searchFilters';

const rpc = supabase.rpc as jest.Mock;
const from = supabase.from as jest.Mock;
const calls = (name: string) => rpc.mock.calls.filter(c => c[0] === name).map(c => c[1]);
const productCalls = () => calls('search_catalog').length;
const countCalls = () => calls('search_catalog_facets').length;

const tick = (ms = 1) => act(() => jest.advanceTimersByTimeAsync(ms));

let countsFail = false;

beforeEach(() => {
  jest.useFakeTimers();
  countsFail = false;
  jest.spyOn(console, 'error').mockImplementation(() => {});
  rpc.mockReset().mockImplementation((name: string) =>
    Promise.resolve(
      name === 'search_catalog_facets'
        ? countsFail
          ? { data: null, error: new Error('timeout') }
          : { data: [{ facet: 'on_sale', value: 'true', n: 3 }], error: null }
        : { data: [], error: null }
    )
  );
  from.mockReset().mockReturnValue({
    select: () => Promise.resolve({ data: [{ name: 'zara' }, { name: 'nike' }], error: null }),
  });
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

type Props = { q: string; f: SearchFilters; withCounts: boolean };
const render = (initialProps: Partial<Props> = {}) =>
  renderHook(
    ({ q, f, withCounts }: Props) =>
      useSupabaseProductSearch(q, f, { browseAll: true, mixStores: true, withCounts }),
    { initialProps: { q: '', f: EMPTY_FILTERS, withCounts: false, ...initialProps } }
  );

const SALE = { ...EMPTY_FILTERS, onSale: true };

describe('useSupabaseProductSearch requests', () => {
  it('loads the first products at once, with one store list request and no counts', async () => {
    await render();
    await tick();
    expect(from).toHaveBeenCalledTimes(1);
    expect(productCalls()).toBe(2);
    expect(countCalls()).toBe(0);
  });

  it('searches again at once when a filter changes', async () => {
    const { rerender } = await render();
    await tick();
    await rerender({ q: '', f: SALE, withCounts: false });
    await tick();
    expect(productCalls()).toBe(4);
    expect(countCalls()).toBe(0);
  });

  it('waits for the typing to stop before it searches for new text', async () => {
    const { rerender } = await render({ withCounts: true });
    await tick();
    for (const q of ['r', 're', 'red']) {
      await rerender({ q, f: EMPTY_FILTERS, withCounts: true });
      await tick(299);
    }
    expect(productCalls()).toBe(2);
    expect(countCalls()).toBe(1);
    await tick();
    expect(calls('search_catalog').slice(2)).toEqual([expect.objectContaining({ q: 'red' })]);
    expect(calls('search_catalog_facets').slice(1)).toEqual([expect.objectContaining({ q: 'red' })]);
  });

  it('asks for the counts when they are first wanted, once for each set of filters', async () => {
    const { result, rerender } = await render();
    await tick();
    const show = async (f: SearchFilters, withCounts: boolean) => {
      await rerender({ q: '', f, withCounts });
      await tick();
    };

    await show(EMPTY_FILTERS, true);
    expect(countCalls()).toBe(1);
    expect(result.current.facets.onSale).toBe(3);
    expect(result.current.facetsLoading).toBe(false);
    await show(EMPTY_FILTERS, false);
    await show(EMPTY_FILTERS, true);
    expect(countCalls()).toBe(1);
    await show(SALE, true);
    expect(countCalls()).toBe(2);
    await show(EMPTY_FILTERS, true);
    expect(countCalls()).toBe(2);
    expect(result.current.facetsLoading).toBe(false);
  });

  it('asks for the counts again on a pull to refresh', async () => {
    const { result } = await render({ withCounts: true });
    await tick();
    await act(async () => result.current.refresh());
    await tick();
    expect(countCalls()).toBe(2);
    expect(from).toHaveBeenCalledTimes(2);
    expect(productCalls()).toBe(4);
  });

  it('reports a failed counts request and can ask again', async () => {
    countsFail = true;
    const { result } = await render({ withCounts: true });
    expect(result.current.facetsLoading).toBe(true);
    await tick();
    expect(result.current.facetsError).toBe(true);
    expect(result.current.facetsLoading).toBe(false);
    expect(result.current.error).toBeNull();

    countsFail = false;
    await act(async () => result.current.retryFacets());
    await tick();
    expect(countCalls()).toBe(2);
    expect(result.current.facetsError).toBe(false);
    expect(result.current.facets.onSale).toBe(3);
  });

  it('shows loading, not the old error, when the panel opens again after a failure', async () => {
    countsFail = true;
    const { result, rerender } = await render({ withCounts: true });
    await tick();
    await rerender({ q: '', f: EMPTY_FILTERS, withCounts: false });
    rpc.mockImplementation(() => new Promise(() => {}));
    await rerender({ q: '', f: EMPTY_FILTERS, withCounts: true });
    await tick();
    expect(countCalls()).toBe(2);
    expect(result.current.facetsError).toBe(false);
    expect(result.current.facetsLoading).toBe(true);
  });
});
