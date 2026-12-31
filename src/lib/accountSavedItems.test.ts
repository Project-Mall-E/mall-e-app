import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAccountSavedItemsStore, RETRY_DELAY_MS } from './accountSavedItems';
import { makeProduct } from '../testUtils';
import { catalogRow, createFakeAccount } from '../testUtils/fakeAccount';

const A = 'account-a';
const B = 'account-b';

/** What an older version left on the phone. */
const phoneData = {
  subscribedStores: ['Nike', 'Gap'],
  favorites: [makeProduct(2), makeProduct(1)],
  favoritesNewestFirst: true,
  lists: [
    {
      id: '1700000000000',
      name: 'Summer',
      createdAt: '2026-01-01T00:00:00.000Z',
      products: [makeProduct(3), makeProduct(4)],
    },
  ],
};

const oldKey = `@mall_e_user_data:${A}`;
const putOnPhone = () => AsyncStorage.setItem(oldKey, JSON.stringify(phoneData));

const settle = async () => {
  for (let i = 0; i < 20; i++) await new Promise((resolve) => setImmediate(resolve));
};

function setUp() {
  const account = createFakeAccount();
  account.tables.products = [1, 2, 3, 4, 5].map((n) => catalogRow(n));
  account.tables.profiles = [{ id: A, onboarded_at: '2026-01-01' }, { id: B, onboarded_at: null }];
  return account;
}

const links = (products: { item_link: string }[]) =>
  products.map((p) => p.item_link.split('/').pop());

const opened: { close: () => void }[] = [];
const newStore = (client: never) => {
  const store = createAccountSavedItemsStore(client);
  // Closed after the test, so no retry is left waiting.
  opened.push(store);
  return store;
};

const open = async (client: never, userId = A) => {
  const store = newStore(client);
  const result = await store.load(userId);
  await settle();
  return { store, result, items: () => store.items(userId)! };
};

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  opened.splice(0).forEach((store) => store.close());
  jest.useRealTimers();
});

it('copies the items on the phone to the account, then removes them from the phone', async () => {
  const { client, tables } = setUp();
  await putOnPhone();

  const first = await open(client);

  expect(tables.store_favorites.map((r) => r.store_name)).toEqual(['Nike', 'Gap']);
  expect(tables.product_favorites).toHaveLength(2);
  expect(tables.lists.map((r) => r.name)).toEqual(['Summer']);
  expect(tables.list_items).toHaveLength(2);
  expect(await AsyncStorage.getItem(oldKey)).toBeNull();

  // A second phone with no data of its own.
  await AsyncStorage.clear();
  const second = await open(client);
  for (const phone of [first, second]) {
    expect(phone.items().subscribedStores).toEqual(['Nike', 'Gap']);
    expect(links(phone.items().favorites)).toEqual(['2', '1']);
    expect(links(phone.items().lists[0].products)).toEqual(['3', '4']);
  }
});

it('finishes a copy that stopped halfway, with nothing lost or doubled', async () => {
  const { client, tables, state } = setUp();
  await putOnPhone();
  state.writesLeft = 4;

  const first = await open(client);
  expect(links(first.items().favorites)).toEqual(['2', '1']);
  expect(await AsyncStorage.getItem(oldKey)).not.toBeNull();
  first.store.close();

  state.writesLeft = Infinity;
  const again = await open(client);
  expect(tables.product_favorites).toHaveLength(2);
  expect(tables.lists).toHaveLength(1);
  expect(tables.list_items).toHaveLength(2);
  expect(links(again.items().lists[0].products)).toEqual(['3', '4']);
  expect(await AsyncStorage.getItem(oldKey)).toBeNull();
});

it('does not double what two phones both hold', async () => {
  const { client, tables } = setUp();
  await putOnPhone();
  (await open(client)).store.close();
  await AsyncStorage.clear();
  await putOnPhone();
  await open(client);

  expect(tables.store_favorites).toHaveLength(2);
  expect(tables.product_favorites).toHaveLength(2);
  expect(tables.lists).toHaveLength(1);
  expect(tables.list_items).toHaveLength(2);
});

it('keeps a change made without a network, says so once, and sends it later', async () => {
  const { client, tables, state } = setUp();
  await putOnPhone();
  const { store, items } = await open(client);
  const notSent = jest.fn();
  store.onNotSent!(notSent);
  jest.useFakeTimers({ doNotFake: ['setImmediate'] });

  state.offline = true;
  store.addFavorite(A, makeProduct(5));
  await settle();
  store.unfollowStore(A, 'Gap');
  await settle();
  expect(links(items().favorites)).toEqual(['5', '2', '1']);
  expect(notSent).toHaveBeenCalledTimes(1);

  // The app is closed and started again, still without a network.
  store.close();
  const restarted = await open(client);
  expect(links(restarted.items().favorites)).toEqual(['5', '2', '1']);
  expect(restarted.items().subscribedStores).toEqual(['Nike']);

  state.offline = false;
  await jest.advanceTimersByTimeAsync(RETRY_DELAY_MS);
  await settle();
  expect(tables.product_favorites).toHaveLength(3);
  expect(tables.store_favorites.map((r) => r.store_name)).toEqual(['Nike']);
});

it('follows the account: a removal on another phone reaches this one', async () => {
  const { client } = setUp();
  await putOnPhone();
  const first = await open(client);
  const listener = jest.fn();
  first.store.onItemsChanged!(listener);
  const stores = first.items().subscribedStores;

  const other = newStore(client);
  const copy = await AsyncStorage.getItem(`@mall_e_account_items:${A}`);
  await AsyncStorage.removeItem(`@mall_e_account_items:${A}`);
  await other.load(A);
  other.removeFavorite(A, makeProduct(1));
  other.deleteList(A, other.items(A)!.lists[0].id);
  await settle();
  await AsyncStorage.setItem(`@mall_e_account_items:${A}`, copy!);

  first.store.refresh!();
  await settle();
  expect(links(first.items().favorites)).toEqual(['2']);
  expect(first.items().lists).toEqual([]);
  expect(listener).toHaveBeenCalledTimes(1);
  // A part that did not change stays the same object, so nothing redraws for it.
  expect(first.items().subscribedStores).toBe(stores);
});

it('shows the current price, and keeps a product that left the catalog', async () => {
  const { client, tables, state } = setUp();
  await putOnPhone();
  (await open(client)).store.close();
  tables.products = [catalogRow(1, 99), catalogRow(3), catalogRow(4)];

  state.reads = [];
  const { store, items } = await open(client);

  expect(items().favorites).toMatchObject([
    { item_name: 'Item 2', price: '$2.00', unavailable: true },
    { item_name: 'Item 1', price: '$99.00' },
  ]);
  expect(items().favorites[1].unavailable).toBeUndefined();
  expect(state.reads.filter((t) => t === 'products')).toHaveLength(1);

  // Without a network the last known items still show.
  state.offline = true;
  store.close();
  const offline = await open(client);
  expect(offline.items().favorites[0].unavailable).toBe(true);
  expect(offline.items().favorites[1].price).toBe('$99.00');
});

it('never shows or sends one account the items of another', async () => {
  const { client, tables, state } = setUp();
  await putOnPhone();
  state.offline = true;
  const { store } = await open(client);

  state.offline = false;
  state.session = B;
  // A retry for the first account, after the second one signed in, sends nothing.
  store.refresh!();
  await settle();
  expect(tables.product_favorites).toEqual([]);

  await store.load(B);
  await settle();
  expect(store.items(A)).toBeNull();
  expect(store.items(B)).toEqual({ subscribedStores: ['AmericanEagle'], favorites: [], lists: [] });
  expect(tables.store_favorites).toEqual([expect.objectContaining({ user_id: B })]);

  state.session = A;
  const back = await open(client);
  expect(links(back.items().favorites)).toEqual(['2', '1']);
  expect(tables.product_favorites.every((r) => r.user_id === A)).toBe(true);
});

it('keeps on the phone what the account refuses, and says so', async () => {
  const { client, tables, state } = setUp();
  await putOnPhone();
  state.full.add('product_favorites');
  const store = newStore(client);
  const refused = jest.fn();
  store.onRefused!(refused);
  await store.load(A);
  await settle();

  expect(refused).toHaveBeenCalledTimes(2);
  expect(links(store.items(A)!.favorites)).toEqual(['2', '1']);
  expect(tables.lists).toHaveLength(1);
  expect(await AsyncStorage.getItem(oldKey)).not.toBeNull();

  // Removing one takes it away for good, and the next start sends the other again.
  store.removeFavorite(A, makeProduct(1));
  await settle();
  store.close();
  state.full.clear();
  const again = await open(client);
  expect(links(again.items().favorites)).toEqual(['2']);
  expect(tables.product_favorites).toHaveLength(1);
  expect(await AsyncStorage.getItem(oldKey)).toBeNull();
});

it('does not show an empty account when a new phone cannot reach it', async () => {
  const { client, state } = setUp();
  state.offline = true;
  const store = newStore(client);

  await expect(store.load(A)).rejects.toThrow('Network request failed');
  expect(store.items(A)).toBeNull();
});

it('keeps the saved price apart from the current price, also over a restart', async () => {
  const { client, tables, state } = setUp();
  const { store, items } = await open(client);
  store.createList(A, { id: 'l', name: 'Sale', products: [], createdAt: '2026-01-01T00:00:00.000Z' });
  store.addFavorite(A, makeProduct(3));
  store.addToList(A, 'l', makeProduct(4));
  await settle();
  const saved = () => [items().favorites[0], items().lists[0].products[0]];
  expect(saved().map((p) => p.saved_price)).toEqual(['$3.00', '$4.00']);

  tables.products = [catalogRow(3, 2), catalogRow(4, 1)];
  store.refresh!();
  await settle();
  const prices = (products: { price: string; saved_price?: string }[]) =>
    products.map((p) => [p.price, p.saved_price]);
  expect(prices(saved())).toEqual([
    ['$2.00', '$3.00'],
    ['$1.00', '$4.00'],
  ]);

  // Started again with only the copy on the phone.
  store.close();
  state.offline = true;
  const restarted = await open(client);
  expect(prices([restarted.items().favorites[0], restarted.items().lists[0].products[0]])).toEqual([
    ['$2.00', '$3.00'],
    ['$1.00', '$4.00'],
  ]);
});

it('takes the current price as the saved one when an item is saved again', async () => {
  const { client, tables } = setUp();
  const { store, items } = await open(client);
  const old = { ...makeProduct(3), price: '$2', saved_price: '$3' };

  store.addFavorite(A, old);
  expect(items().favorites[0].saved_price).toBe('$2');
  await settle();
  expect(tables.product_favorites[0].price_text).toBe('$2');
});

it('keeps the saved price of a product that left the catalog', async () => {
  const { client, tables } = setUp();
  const { store, items } = await open(client);
  store.addFavorite(A, makeProduct(3));
  await settle();

  tables.products = [];
  store.refresh!();
  await settle();

  expect(items().favorites[0]).toMatchObject({ unavailable: true, saved_price: '$3.00' });
});

it('does not give a row with no price the saved price of another row', async () => {
  const { client, tables } = setUp();
  let catalogDown = false;
  const flaky = {
    auth: (client as { auth: unknown }).auth,
    from: (table: string) => {
      if (catalogDown && table === 'products') throw new Error('No catalog');
      return (client as { from: (name: string) => unknown }).from(table);
    },
  } as never;
  const { store, items } = await open(flaky);
  store.createList(A, { id: 'l', name: 'Sale', products: [], createdAt: '2026-01-01T00:00:00.000Z' });
  store.addFavorite(A, makeProduct(3));
  store.addToList(A, 'l', makeProduct(3));
  await settle();
  tables.product_favorites[0].price_text = null;
  tables.list_items[0].price_text = '$9';

  catalogDown = true;
  store.refresh!();
  await settle();

  expect(items().lists[0].products[0].saved_price).toBe('$9');
  expect(items().favorites[0].saved_price).toBeUndefined();
});
