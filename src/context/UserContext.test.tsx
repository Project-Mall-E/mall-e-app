import { renderHook, act, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useUser } from './UserContext';
import { Providers, makeProduct } from '../testUtils';

const KEY = '@mall_e_user_data';

beforeEach(async () => {
  await AsyncStorage.clear();
});

const setup = async () => {
  const hook = await renderHook(() => useUser(), { wrapper: Providers });
  // Let the initial load from storage finish.
  await act(async () => {});
  return hook;
};

describe('UserContext', () => {
  it('follows and unfollows a store', async () => {
    const { result } = await setup();
    expect(result.current.subscribedStores).toEqual(['AmericanEagle']);

    await act(() => result.current.toggleStoreSubscription('Zara'));
    expect(result.current.subscribedStores).toEqual(['AmericanEagle', 'Zara']);

    await act(() => result.current.toggleStoreSubscription('AmericanEagle'));
    expect(result.current.subscribedStores).toEqual(['Zara']);
  });

  it('adds and removes a favorite', async () => {
    const { result } = await setup();
    const a = makeProduct(1);
    const b = makeProduct(2);

    await act(() => result.current.toggleFavorite(a));
    await act(() => result.current.toggleFavorite(b));
    expect(result.current.isFavorite(a)).toBe(true);
    // Newest first.
    expect(result.current.favorites.map((p) => p.item_link)).toEqual([b.item_link, a.item_link]);

    await act(() => result.current.toggleFavorite(a));
    expect(result.current.isFavorite(a)).toBe(false);
    expect(result.current.favorites).toEqual([b]);
  });

  it('creates and deletes a list', async () => {
    // createList uses Date.now() as the id, so give each call its own millisecond.
    let now = 1_700_000_000_000;
    const nowSpy = jest.spyOn(Date, 'now').mockImplementation(() => now++);
    const { result } = await setup();

    await act(() => result.current.createList('Summer'));
    await act(() => result.current.createList('Winter'));
    expect(result.current.lists.map((l) => l.name)).toEqual(['Summer', 'Winter']);

    const summerId = result.current.lists[0].id;
    await act(() => result.current.deleteList(summerId));
    expect(result.current.lists.map((l) => l.name)).toEqual(['Winter']);
    nowSpy.mockRestore();
  });

  it('adds a product to a list once and removes it', async () => {
    const { result } = await setup();
    const p = makeProduct(3);
    await act(() => result.current.createList('Gifts'));
    const id = result.current.lists[0].id;

    await act(() => result.current.addToList(id, p));
    await act(() => result.current.addToList(id, p));
    expect(result.current.lists[0].products).toEqual([p]);

    await act(() => result.current.removeFromList(id, p));
    expect(result.current.lists[0].products).toEqual([]);
  });

  it('loads saved data and keeps the saved favorites order', async () => {
    const a = makeProduct(1);
    const b = makeProduct(2);
    await AsyncStorage.setItem(
      KEY,
      JSON.stringify({
        subscribedStores: ['Nike'],
        favorites: [b, a],
        lists: [{ id: 'l1', name: 'Saved', products: [], createdAt: '2026-01-01T00:00:00.000Z' }],
        favoritesNewestFirst: true,
      })
    );

    const { result } = await setup();
    await waitFor(() => expect(result.current.subscribedStores).toEqual(['Nike']));
    expect(result.current.favorites).toEqual([b, a]);
    expect(result.current.lists.map((l) => l.name)).toEqual(['Saved']);
  });

  it('reverses favorites saved by an older version, once', async () => {
    const a = makeProduct(1);
    const b = makeProduct(2);
    await AsyncStorage.setItem(KEY, JSON.stringify({ subscribedStores: [], favorites: [a, b], lists: [] }));

    const { result } = await setup();
    await waitFor(() => expect(result.current.favorites).toEqual([b, a]));
    const saved = JSON.parse((await AsyncStorage.getItem(KEY)) as string);
    expect(saved.favoritesNewestFirst).toBe(true);
    expect(saved.favorites).toEqual([b, a]);
  });

  it('saves changes to storage', async () => {
    const { result } = await setup();
    await act(() => result.current.toggleStoreSubscription('Zara'));
    await act(async () => {});
    const saved = JSON.parse((await AsyncStorage.getItem(KEY)) as string);
    expect(saved.subscribedStores).toEqual(['AmericanEagle', 'Zara']);
  });
});
