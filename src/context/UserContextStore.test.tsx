import React from 'react';
import { renderHook, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { UserProvider, useUser } from './UserContext';
import { createPhoneSavedItemsStore, SavedItemsStore } from '../lib/savedItems';
import { makeProduct } from '../testUtils';

it('takes its saved items from the store it is given, and sends it each action', async () => {
  const items = { subscribedStores: ['Nike'], favorites: [makeProduct(1)], lists: [] };
  const added = { ...items, favorites: [makeProduct(2), makeProduct(1)] };
  const standIn: SavedItemsStore = {
    ...createPhoneSavedItemsStore(),
    load: jest.fn().mockResolvedValue({ items, damaged: false }),
    items: () => items,
    addFavorite: jest.fn().mockReturnValue(added),
    close: jest.fn(),
  };
  const read = jest.spyOn(AsyncStorage, 'getItem');

  const { result, unmount } = await renderHook(() => useUser(), {
    wrapper: ({ children }) => (
      <UserProvider userId="account-a" savedItemsStore={standIn}>
        {children}
      </UserProvider>
    ),
  });
  await act(async () => {});
  expect(result.current.favorites).toEqual([makeProduct(1)]);
  expect(result.current.subscribedStores).toEqual(['Nike']);

  await act(() => result.current.toggleFavorite(makeProduct(2)));
  expect(standIn.addFavorite).toHaveBeenCalledWith('account-a', makeProduct(2));
  expect(result.current.favorites).toEqual(added.favorites);
  expect(read).not.toHaveBeenCalled();

  await unmount();
  expect(standIn.close).toHaveBeenCalled();
});
