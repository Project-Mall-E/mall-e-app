import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createPhoneSavedItemsStore, SAVE_DELAY_MS } from './savedItems';
import { makeProduct } from '../testUtils';
import { List } from '../types';

const SHARED_KEY = '@mall_e_user_data';
const KEY = `${SHARED_KEY}:account-a`;
const setItem = AsyncStorage.setItem as jest.Mock;

const list = (id: string, ...numbers: number[]): List => ({
  id,
  name: `List ${id}`,
  products: numbers.map(makeProduct),
  createdAt: '2026-01-01T00:00:00.000Z',
});
const saved = async (key = KEY) => JSON.parse((await AsyncStorage.getItem(key)) as string);
const wait = () => new Promise<void>((resolve) => setTimeout(resolve, SAVE_DELAY_MS + 50));

beforeEach(async () => {
  await AsyncStorage.clear();
});
afterEach(() => jest.restoreAllMocks());

const open = async (userId = 'account-a') => {
  const store = createPhoneSavedItemsStore();
  await store.load(userId);
  return store;
};

it.each([
  ['the current format', KEY, true, [1, 2]],
  ['the format with the oldest favorite first', KEY, undefined, [2, 1]],
  ['the data from before accounts were separate', SHARED_KEY, undefined, [2, 1]],
])('loads %s', async (_name, key, favoritesNewestFirst, order) => {
  await AsyncStorage.setItem(
    key,
    JSON.stringify({
      subscribedStores: ['Nike'],
      favorites: [makeProduct(1), makeProduct(2)],
      lists: [list('l1', 3)],
      favoritesNewestFirst,
    })
  );
  const store = createPhoneSavedItemsStore();

  expect(await store.load('account-a')).toEqual({
    items: {
      subscribedStores: ['Nike'],
      favorites: order.map(makeProduct),
      lists: [list('l1', 3)],
    },
    damaged: false,
  });
});

it('saves what each action changed', async () => {
  const store = await open();

  store.followStore('account-a', 'Zara');
  store.followStore('account-a', 'Zara');
  store.followStore('account-a', 'Nike');
  store.unfollowStore('account-a', 'AmericanEagle');
  store.addFavorite('account-a', makeProduct(1));
  store.addFavorite('account-a', makeProduct(2));
  store.addFavorite('account-a', makeProduct(2));
  store.removeFavorite('account-a', makeProduct(1));
  store.createList('account-a', list('l1'));
  store.createList('account-a', list('l2'));
  store.addToList('account-a', 'l1', makeProduct(3));
  store.addToList('account-a', 'l1', makeProduct(3));
  store.addToList('account-a', 'l1', makeProduct(4));
  store.removeFromList('account-a', 'l1', makeProduct(3));
  store.deleteList('account-a', 'l2');
  await wait();

  expect(await saved()).toEqual({
    subscribedStores: ['Zara', 'Nike'],
    favorites: [makeProduct(2)],
    lists: [list('l1', 4)],
    favoritesNewestFirst: true,
  });
});

it('changes nothing for an account that is not loaded', async () => {
  const store = await open();
  await wait();
  setItem.mockClear();

  expect(store.addFavorite('account-b', makeProduct(1))).toBeNull();
  expect(store.items('account-b')).toBeNull();
  store.close();
  expect(store.addFavorite('account-a', makeProduct(1))).toBeNull();
  await wait();
  expect(setItem.mock.calls.filter(([key]) => key === KEY)).toHaveLength(0);
});

it('writes at once in the background', async () => {
  const store = await open();
  const state = AppState.currentState;
  AppState.currentState = 'background';
  store.addFavorite('account-a', makeProduct(1));
  AppState.currentState = state;

  expect((await saved()).favorites).toEqual([makeProduct(1)]);
});

it('drops a load that a later one replaced', async () => {
  const store = createPhoneSavedItemsStore();
  const first = store.load('account-a');
  const second = store.load('account-b');

  expect(await first).toBeNull();
  expect(await second).not.toBeNull();
  expect(store.items('account-a')).toBeNull();
});

it('does not let a waiting change bring back cleared items', async () => {
  const store = await open();
  store.addFavorite('account-a', makeProduct(1));
  store.clear('account-a');
  await wait();

  expect((await saved()).favorites).toEqual([]);
});

it('tells the listener that a save failed, until it stops listening', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  const store = await open();
  const listener = jest.fn();
  const stop = store.onSaveFailed(listener);

  setItem.mockRejectedValueOnce(new Error('disk full'));
  store.addFavorite('account-a', makeProduct(1));
  store.flush();
  await wait();
  expect(listener).toHaveBeenCalledTimes(1);

  stop();
  setItem.mockRejectedValueOnce(new Error('disk full'));
  store.addFavorite('account-a', makeProduct(2));
  store.flush();
  await wait();
  expect(listener).toHaveBeenCalledTimes(1);
});
