// What needs an account is refused and reported when signed out, and nothing is kept.
import React from 'react';
import { act, renderHook } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { UserProvider, useUser, useUserActions } from './UserContext';
import { makeProduct, waitForSave } from '../testUtils';

const product = makeProduct(1);
const onNeedsAccount = jest.fn();

const render = (userId: string | null) =>
  renderHook(() => ({ user: useUser(), actions: useUserActions() }), {
    wrapper: ({ children }) => (
      <UserProvider userId={userId} onNeedsAccount={onNeedsAccount}>
        {children}
      </UserProvider>
    ),
  });

beforeEach(async () => {
  onNeedsAccount.mockClear();
  await AsyncStorage.clear();
});

type Actions = ReturnType<typeof useUserActions>;

describe('the account check', () => {
  it.each<[string, (actions: Actions) => void, object]>([
    ['save a product', (a) => a.toggleFavorite(product), { kind: 'favorite', product }],
    ['follow a store', (a) => a.toggleStoreSubscription('Gap'), { kind: 'follow', store: 'Gap' }],
    ['make a list', (a) => void a.createList('Summer'), { kind: 'lists' }],
    ['add to a list', (a) => a.addToList('l1', product), { kind: 'lists', product }],
    ['open the shopping profile', (a) => void a.requireAccount({ kind: 'shoppingProfile' }), { kind: 'shoppingProfile' }],
  ])('refuses to %s when signed out, and keeps nothing', async (_name, act_, asked) => {
    const { result } = await render(null);
    await act(async () => act_(result.current.actions));
    await waitForSave();
    expect(onNeedsAccount.mock.calls).toEqual([[asked]]);
    expect(result.current.user.favorites).toEqual([]);
    expect(result.current.user.lists).toEqual([]);
    expect(result.current.user.subscribedStores).toEqual([]);
    expect(await AsyncStorage.getAllKeys()).toEqual([]);
  });

  it('asks nothing of a signed-in user', async () => {
    const { result } = await render('u1');
    await act(async () => {});
    let allowed = false;
    await act(async () => {
      result.current.actions.toggleFavorite(product);
      allowed = result.current.actions.requireAccount({ kind: 'shoppingProfile' });
    });
    expect(allowed).toBe(true);
    expect(onNeedsAccount).not.toHaveBeenCalled();
    expect(result.current.user.favorites.map((p) => p.item_link)).toEqual([product.item_link]);
    await waitForSave();
  });
});
