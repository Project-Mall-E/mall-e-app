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
});
