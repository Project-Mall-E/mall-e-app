import { renderHook, waitFor, act } from '@testing-library/react-native';
import { useStores } from './useStores';
import { supabase } from '../lib/supabase';

const mockSelect = (result: unknown) => {
  const select = jest.fn(() => (result instanceof Error ? Promise.reject(result) : Promise.resolve(result)));
  (supabase.from as jest.Mock).mockReturnValue({ select });
  return select;
};

beforeEach(() => jest.spyOn(console, 'error').mockImplementation(() => {}));
afterEach(() => jest.restoreAllMocks());

describe('useStores', () => {
  it('loads store names and skips blank ones', async () => {
    const select = mockSelect({ data: [{ name: 'Nike', domain: 'nike.com' }, { name: ' ', domain: 'x.com' }, { name: null }], error: null });
    const { result } = await renderHook(() => useStores());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(supabase.from).toHaveBeenCalledWith('stores');
    expect(select).toHaveBeenCalledWith('name,domain');
    expect(result.current.stores).toEqual(['Nike']);
    expect(result.current.error).toBeNull();
  });

  it('reports an error result and stops loading', async () => {
    mockSelect({ data: null, error: { message: 'denied' } });
    const { result } = await renderHook(() => useStores());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe('Could not load stores.');
    expect(result.current.stores).toEqual([]);
  });

  it('reports a thrown error and stops loading', async () => {
    mockSelect(new Error('network down'));
    const { result } = await renderHook(() => useStores());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe('Could not load stores.');
  });

  it('refetch recovers after a failure', async () => {
    mockSelect({ data: null, error: { message: 'x' } });
    const { result } = await renderHook(() => useStores());
    await waitFor(() => expect(result.current.error).not.toBeNull());
    mockSelect({ data: [{ name: 'Zara' }], error: null });
    await act(async () => {
      await result.current.refetch();
    });
    expect(result.current.error).toBeNull();
    expect(result.current.stores).toEqual(['Zara']);
  });

  it('sends one request for callers that ask together, and keeps the answer for later ones', async () => {
    const select = mockSelect({ data: [{ name: 'Zara' }], error: null });
    const first = await renderHook(() => [useStores(), useStores()]);
    await waitFor(() => expect(first.result.current[1].stores).toEqual(['Zara']));
    const later = await renderHook(() => useStores());
    expect(later.result.current).toMatchObject({ stores: ['Zara'], loading: false });
    expect(select).toHaveBeenCalledTimes(1);
  });

  it('a caller that appears after a failed load tries again', async () => {
    mockSelect({ data: null, error: { message: 'x' } });
    const first = await renderHook(() => useStores());
    await waitFor(() => expect(first.result.current.error).not.toBeNull());
    const select = mockSelect({ data: [{ name: 'Zara' }], error: null });
    const later = await renderHook(() => useStores());
    await waitFor(() => expect(later.result.current.stores).toEqual(['Zara']));
    expect(first.result.current.stores).toEqual(['Zara']);
    expect(select).toHaveBeenCalledTimes(1);
  });

  it('keeps the list when loading it again fails', async () => {
    mockSelect({ data: [{ name: 'Zara' }], error: null });
    const { result } = await renderHook(() => useStores());
    await waitFor(() => expect(result.current.stores).toEqual(['Zara']));
    mockSelect({ data: null, error: { message: 'x' } });
    await act(async () => {
      await result.current.refetch();
    });
    expect(result.current).toMatchObject({ stores: ['Zara'], loading: false, error: null });
  });
});
