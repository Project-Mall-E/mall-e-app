import React from 'react';
import { renderHook, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Toast from 'react-native-toast-message';
import { SavedItemsNotices } from './SavedItemsNotices';
import { UserProvider, useUser } from '../context/UserContext';
import { makeProduct, waitForSave } from '../testUtils';

const KEY = '@mall_e_user_data:account-a';
const setItem = AsyncStorage.setItem as jest.Mock;
let show: jest.SpyInstance;

beforeEach(async () => {
  await AsyncStorage.clear();
  show = jest.spyOn(Toast, 'show').mockImplementation(() => {});
  jest.spyOn(Toast, 'hide').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

const setup = async () => {
  const hook = await renderHook(() => useUser(), {
    wrapper: ({ children }) => (
      <UserProvider userId="account-a">
        {children}
        <SavedItemsNotices />
      </UserProvider>
    ),
  });
  await act(async () => {});
  return hook;
};
const messages = () => show.mock.calls.map(([options]) => options.text1);

it('says nothing when the saved items are fine', async () => {
  const { result } = await setup();
  await act(() => result.current.toggleFavorite(makeProduct(1)));
  await waitForSave();
  expect(messages()).toEqual([]);
});

it('says when saved items could not be read', async () => {
  await AsyncStorage.setItem(KEY, '{"favorites":[');
  await setup();
  expect(messages()).toEqual(['Some saved items could not be read']);
});

it('says when a save fails, and saves everything with the next change', async () => {
  const { result } = await setup();
  await waitForSave();
  setItem.mockRejectedValueOnce(new Error('disk full'));
  await act(() => result.current.toggleFavorite(makeProduct(1)));
  await waitForSave();
  expect(messages()).toEqual(['Could not save your items']);

  await act(() => result.current.toggleFavorite(makeProduct(2)));
  await waitForSave();
  const saved = JSON.parse((await AsyncStorage.getItem(KEY)) as string);
  expect(saved.favorites).toEqual([makeProduct(2), makeProduct(1)]);
});
