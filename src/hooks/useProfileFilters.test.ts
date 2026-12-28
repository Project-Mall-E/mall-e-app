import { renderHook, act } from '@testing-library/react-native';
import { useProfileFilters } from './useProfileFilters';
import { useShoppingProfile, buildSearchFilters } from './useShoppingProfile';
import { EMPTY_FILTERS } from '../utils/searchFilters';

jest.mock('./useShoppingProfile', () => ({
  ...jest.requireActual('./useShoppingProfile'),
  useShoppingProfile: jest.fn(),
}));

const values = { genderPreference: 'mens', shoppingFor: [], sizePreferences: null, categoryPreferences: [] as string[], priceMin: null, priceMax: 80 };

describe('useProfileFilters', () => {
  it('starts from the profile defaults and is not modified', async () => {
    const stable = buildSearchFilters(values, ['nike', 'zara']);
    (useShoppingProfile as jest.Mock).mockReturnValue({ toSearchFilters: () => stable });
    const { result } = await renderHook(() => useProfileFilters());
    expect(result.current.filters).toEqual(stable);
    expect(result.current.filters.gender).toBe('mens');
    expect(result.current.isModified).toBe(false);
  });

  it('a change marks the filters modified', async () => {
    const stable = buildSearchFilters(values, ['nike', 'zara']);
    (useShoppingProfile as jest.Mock).mockReturnValue({ toSearchFilters: () => stable });
    const { result } = await renderHook(() => useProfileFilters());
    await act(async () => result.current.setFilters({ ...result.current.filters, gender: null }));
    expect(result.current.filters.gender).toBeNull();
    expect(result.current.isModified).toBe(true);
  });

  it('a change back to the defaults is not modified, even with the stores in another order', async () => {
    const stable = buildSearchFilters(values, ['nike', 'zara']);
    (useShoppingProfile as jest.Mock).mockReturnValue({ toSearchFilters: () => stable });
    const { result } = await renderHook(() => useProfileFilters());
    await act(async () => result.current.setFilters({ ...stable, stores: ['zara', 'nike'] }));
    expect(result.current.isModified).toBe(false);
  });

  it('a change back to the defaults follows later profile changes again', async () => {
    let current = buildSearchFilters(values, ['nike']);
    (useShoppingProfile as jest.Mock).mockImplementation(() => {
      const f = current;
      return { toSearchFilters: () => f };
    });
    const { result, rerender } = await renderHook(() => useProfileFilters());
    await act(async () => result.current.setFilters({ ...current, gender: null }));
    await act(async () => result.current.setFilters(current));
    current = buildSearchFilters(values, ['nike', 'zara']);
    await rerender({});
    expect(result.current.filters.stores).toEqual(['nike', 'zara']);
  });

  it('drops a change when the defaults later become equal to it', async () => {
    let current = buildSearchFilters(values, ['nike', 'zara']);
    (useShoppingProfile as jest.Mock).mockImplementation(() => {
      const f = current;
      return { toSearchFilters: () => f };
    });
    const { result, rerender } = await renderHook(() => useProfileFilters());
    await act(async () => result.current.setFilters({ ...current, stores: ['nike'] }));
    expect(result.current.isModified).toBe(true);
    current = buildSearchFilters(values, ['nike']);
    await rerender({});
    expect(result.current.isModified).toBe(false);
    current = buildSearchFilters(values, ['nike', 'adidas']);
    await rerender({});
    expect(result.current.filters.stores).toEqual(['nike', 'adidas']);
  });

  it('reset() puts the defaults back', async () => {
    const stable = buildSearchFilters(values, ['nike', 'zara']);
    (useShoppingProfile as jest.Mock).mockReturnValue({ toSearchFilters: () => stable });
    const { result } = await renderHook(() => useProfileFilters());
    await act(async () => result.current.setFilters(EMPTY_FILTERS));
    expect(result.current.isModified).toBe(true);
    await act(async () => result.current.reset());
    expect(result.current.filters).toEqual(stable);
    expect(result.current.isModified).toBe(false);
  });

  it('a user with no gender gets no gender filter', async () => {
    const stable = buildSearchFilters({ ...values, genderPreference: null }, ['nike']);
    (useShoppingProfile as jest.Mock).mockReturnValue({ toSearchFilters: () => stable });
    const { result } = await renderHook(() => useProfileFilters());
    expect(result.current.filters.gender).toBeNull();
  });
});
