/** The saved items as the phone holds them, and what every store of the saved items must do. */
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { List, Product, UserData } from '../types';
import { reportError } from './errorReporting';

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isString = (value: unknown): value is string => typeof value === 'string';
const isOptionalArray = (value: unknown) => value == null || Array.isArray(value);

/** Checks the fields that the screens read without a fallback. */
const isProduct = (value: unknown): value is Product =>
  isObject(value) &&
  isString(value.item_link) &&
  value.item_link !== '' &&
  isString(value.store) &&
  isString(value.item_name) &&
  isString(value.item_image_link) &&
  isString(value.price) &&
  Array.isArray(value.tags) &&
  value.tags.every(isString) &&
  isOptionalArray(value.item_image_links) &&
  isOptionalArray(value.item_descriptions);

interface ParsedItems {
  /** The parts that could be read. A part that is missing or unusable is left out. */
  items: Partial<UserData>;
  /** True when some of the saved text could not be read. */
  damaged: boolean;
}

/** Reads the saved text of one account. */
function parseSavedItems(raw: string): ParsedItems {
  let saved: unknown;
  try {
    saved = JSON.parse(raw);
  } catch {
    return { items: {}, damaged: true };
  }
  if (!isObject(saved)) return { items: {}, damaged: true };

  let damaged = false;
  /** The entries of a saved array that pass `check`. A missing array is not damage. */
  const readArray = <T>(value: unknown, check: (entry: unknown) => entry is T): T[] | undefined => {
    if (value === undefined) return undefined;
    if (!Array.isArray(value)) {
      damaged = true;
      return undefined;
    }
    const good = value.filter(check);
    if (good.length < value.length) damaged = true;
    return good;
  };
  const isListShell = (value: unknown): value is Json & { id: string; name: string } =>
    isObject(value) && isString(value.id) && isString(value.name);

  const lists = readArray(saved.lists, isListShell)?.map((list): List => {
    const products = readArray(list.products, isProduct);
    // A list without its products is damage too.
    if (products === undefined) damaged = true;
    return { ...(list as unknown as List), products: products ?? [] };
  });

  return {
    items: {
      subscribedStores: readArray(saved.subscribedStores, isString),
      favorites: readArray(saved.favorites, isProduct),
      lists,
      favoritesNewestFirst: saved.favoritesNewestFirst === true,
    },
    damaged,
  };
}

const copyPrefix = (key: string) => `${key}:unreadable`;

/**
 * Copies unreadable saved text to a free key, so no older copy is replaced. Does nothing when a
 * copy of the same text exists. Throws when the copy cannot be made.
 */
export async function keepUnreadableCopy(key: string, raw: string, isCurrent: () => boolean) {
  for (let n = 1; ; n++) {
    const copyKey = n === 1 ? copyPrefix(key) : `${copyPrefix(key)}:${n}`;
    const existing = await AsyncStorage.getItem(copyKey);
    if (existing === raw) return;
    if (existing !== null) continue;
    // A load dropped by a reset or an account change must not write anything.
    if (isCurrent()) await AsyncStorage.setItem(copyKey, raw);
    return;
  }
}

/** Removes every copy made for `key`. */
async function removeUnreadableCopies(key: string) {
  const prefix = copyPrefix(key);
  const keys = await AsyncStorage.getAllKeys();
  const copies = keys.filter((k) => k === prefix || k.startsWith(`${prefix}:`));
  if (copies.length > 0) await AsyncStorage.multiRemove(copies);
}

/** The saved items of one account. Favorites are newest first. */
export type SavedData = Pick<UserData, 'subscribedStores' | 'favorites' | 'lists'>;

export const emptySavedData = (): SavedData => ({
  subscribedStores: ['AmericanEagle'],
  favorites: [],
  lists: [],
});

export interface LoadedSavedData {
  items: SavedData;
  /** True when some of the saved items could not be read. */
  damaged: boolean;
}

/**
 * Where the saved items of the signed-in account are kept. A store holds one account at a time.
 * An action changes that account's items at once and returns them; it is saved later. It returns
 * null, and changes nothing, when the items of `userId` are not loaded.
 */
export interface SavedItemsStore {
  /**
   * Reads the account's items. Resolves to null when a later `load`, `clear` or `close` replaced
   * this one. Rejects when the items cannot be read, and then nothing is written over them.
   */
  load(userId: string): Promise<LoadedSavedData | null>;
  /** The loaded items, or null. */
  items(userId: string): SavedData | null;
  followStore(userId: string, storeName: string): SavedData | null;
  unfollowStore(userId: string, storeName: string): SavedData | null;
  addFavorite(userId: string, product: Product): SavedData | null;
  removeFavorite(userId: string, product: Product): SavedData | null;
  createList(userId: string, list: List): SavedData | null;
  deleteList(userId: string, listId: string): SavedData | null;
  addToList(userId: string, listId: string, product: Product): SavedData | null;
  removeFromList(userId: string, listId: string, product: Product): SavedData | null;
  /**
   * Removes everything saved for the account, at once and even while it is not loaded. The
   * account is then loaded with the returned items.
   */
  clear(userId: string): SavedData;
  /** Saves any change that is still waiting. */
  flush(): void;
  /** Saves any change that is still waiting and unloads the account. */
  close(): void;
  /** Calls `listener` each time a change could not be saved. Returns a function that stops it. */
  onSaveFailed(listener: () => void): () => void;
  // The rest is only for a store that also keeps the items somewhere else.
  /** Reads the items again, and sends the changes that are waiting. */
  refresh?(): void;
  /** Calls `listener` when the items change without an action here. */
  onItemsChanged?(listener: (userId: string, items: SavedData) => void): () => void;
  /** Calls `listener` when changes could not be sent and are kept to be sent later. */
  onNotSent?(listener: () => void): () => void;
  /** Calls `listener` when the account refused a change. */
  onRefused?(listener: () => void): () => void;
}

/** A random id in the form of a uuid, which the account asks of a list. */
export const newListId = () =>
  'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () =>
    Math.floor(Math.random() * 16).toString(16)
  );

/** How long quick changes are collected before they are written to the phone. */
export const SAVE_DELAY_MS = 500;

/** Older versions saved everything under this one key, shared by every account on the phone. */
const SHARED_STORAGE_KEY = '@mall_e_user_data';
const storageKey = (userId: string) => `${SHARED_STORAGE_KEY}:${userId}`;
/** The one account that may take over the shared data. */
const SHARED_OWNER_KEY = `${SHARED_STORAGE_KEY}_owner`;

/** True when the shared data is unclaimed or already belongs to this account. */
async function mayClaimSharedData(userId: string) {
  const owner = await AsyncStorage.getItem(SHARED_OWNER_KEY);
  return owner === null || owner === userId;
}

async function removeSharedData(userId: string) {
  if (!(await mayClaimSharedData(userId))) return;
  // Claim first, so no other account can copy the data if removing it fails.
  await AsyncStorage.setItem(SHARED_OWNER_KEY, userId);
  await AsyncStorage.removeItem(SHARED_STORAGE_KEY);
}

/**
 * Reads the account's saved data. The first account to sign in takes over the shared data.
 * Text that cannot be read is copied aside first; if that fails the load fails, so the next
 * save cannot replace the only copy.
 */
async function readAccountData(
  userId: string,
  isCurrent: () => boolean
): Promise<LoadedSavedData & { found: boolean }> {
  let raw = await AsyncStorage.getItem(storageKey(userId));
  if (raw === null && (await mayClaimSharedData(userId))) {
    raw = await AsyncStorage.getItem(SHARED_STORAGE_KEY);
    // A load dropped by a reset or an account change must not write anything.
    if (raw !== null && isCurrent()) {
      // One write claims and copies the data, so no reset can land between the two, and no
      // other account can copy the data if removing the shared key fails.
      await AsyncStorage.multiSet([
        [SHARED_OWNER_KEY, userId],
        [storageKey(userId), raw],
      ]);
      await AsyncStorage.removeItem(SHARED_STORAGE_KEY).catch((error) => {
        reportError('Error removing shared user data', error);
      });
    }
  }
  if (raw === null) return { items: emptySavedData(), damaged: false, found: false };

  const { items, damaged } = parseSavedItems(raw);
  if (damaged) {
    reportError('Unreadable saved items', new Error('The saved items are damaged'));
    await keepUnreadableCopy(storageKey(userId), raw, isCurrent);
  }
  const defaults = emptySavedData();
  const favorites = items.favorites ?? defaults.favorites;
  return {
    items: {
      subscribedStores: items.subscribedStores ?? defaults.subscribedStores,
      // Older versions saved favorites oldest first.
      favorites: items.favoritesNewestFirst ? favorites : [...favorites].reverse(),
      lists: items.lists ?? defaults.lists,
    },
    damaged,
    found: true,
  };
}

/** The account's items that are saved on this phone alone, or null when there are none. */
export async function readPhoneItems(
  userId: string,
  isCurrent: () => boolean
): Promise<LoadedSavedData | null> {
  const { items, damaged, found } = await readAccountData(userId, isCurrent);
  return found ? { items, damaged } : null;
}

/** Removes the items that `readPhoneItems` reads. A copy of unreadable text stays. */
export async function removePhoneItems(userId: string) {
  await removeSharedData(userId);
  await AsyncStorage.removeItem(storageKey(userId));
}

/** Removes every copy of unreadable text of the account. */
export const removePhoneCopies = (userId: string) => removeUnreadableCopies(storageKey(userId));

/** Keeps the saved items on the phone. */
export function createPhoneSavedItemsStore(): SavedItemsStore {
  let loaded: { userId: string; items: SavedData } | null = null;
  // The change that is not yet written to the phone.
  let unsaved: { userId: string; items: SavedData } | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  // Counts loads, so a slow read for an earlier account (or before a reset) is dropped.
  let generation = 0;
  const failureListeners = new Set<() => void>();

  const flush = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    const pending = unsaved;
    unsaved = null;
    if (pending === null) return;
    const userData: UserData = { ...pending.items, favoritesNewestFirst: true };
    AsyncStorage.setItem(storageKey(pending.userId), JSON.stringify(userData)).catch((error) => {
      reportError('Error saving user data', error);
      // The next change writes everything again.
      failureListeners.forEach((listener) => listener());
    });
  };

  const save = () => {
    unsaved = loaded;
    if (timer !== null) clearTimeout(timer);
    // In the background the app can be closed at any time, so do not wait there.
    if (AppState.currentState === 'background') flush();
    else timer = setTimeout(flush, SAVE_DELAY_MS);
  };

  const change = (userId: string, apply: (items: SavedData) => Partial<SavedData>) => {
    if (loaded?.userId !== userId) return null;
    loaded = { userId, items: { ...loaded.items, ...apply(loaded.items) } };
    save();
    return loaded.items;
  };

  const changeList = (userId: string, listId: string, apply: (products: Product[]) => Product[]) =>
    change(userId, ({ lists }) => ({
      lists: lists.map((list) =>
        list.id === listId ? { ...list, products: apply(list.products) } : list
      ),
    }));

  const without = (products: Product[], product: Product) =>
    products.filter((p) => p.item_link !== product.item_link);
  const has = (products: Product[], product: Product) =>
    products.some((p) => p.item_link === product.item_link);

  const unload = () => {
    flush();
    loaded = null;
    return ++generation;
  };

  return {
    async load(userId) {
      // The earlier account's last change is written before anything is read.
      const mine = unload();
      const isCurrent = () => mine === generation;
      const { items, damaged } = await readAccountData(userId, isCurrent);
      if (!isCurrent()) return null;
      loaded = { userId, items };
      // Writes the data back in the current format.
      save();
      return { items, damaged };
    },
    items: (userId) => (loaded?.userId === userId ? loaded.items : null),
    followStore: (userId, storeName) =>
      change(userId, ({ subscribedStores }) => ({
        subscribedStores: subscribedStores.includes(storeName)
          ? subscribedStores
          : [...subscribedStores, storeName],
      })),
    unfollowStore: (userId, storeName) =>
      change(userId, ({ subscribedStores }) => ({
        subscribedStores: subscribedStores.filter((s) => s !== storeName),
      })),
    addFavorite: (userId, product) =>
      change(userId, ({ favorites }) => ({
        favorites: has(favorites, product) ? favorites : [product, ...favorites],
      })),
    removeFavorite: (userId, product) =>
      change(userId, ({ favorites }) => ({ favorites: without(favorites, product) })),
    createList: (userId, list) => change(userId, ({ lists }) => ({ lists: [...lists, list] })),
    deleteList: (userId, listId) =>
      change(userId, ({ lists }) => ({ lists: lists.filter((list) => list.id !== listId) })),
    addToList: (userId, listId, product) =>
      changeList(userId, listId, (products) =>
        has(products, product) ? products : [...products, product]
      ),
    removeFromList: (userId, listId, product) =>
      changeList(userId, listId, (products) => without(products, product)),
    clear(userId) {
      generation++;
      removeSharedData(userId).catch((error) => {
        reportError('Error removing shared user data', error);
      });
      removeUnreadableCopies(storageKey(userId)).catch((error) => {
        reportError('Error removing copies of unreadable items', error);
      });
      loaded = { userId, items: emptySavedData() };
      // Replaces a change that is still waiting, so it cannot bring the old items back.
      unsaved = loaded;
      flush();
      return loaded.items;
    },
    flush,
    close: () => {
      unload();
    },
    onSaveFailed(listener) {
      failureListeners.add(listener);
      return () => {
        failureListeners.delete(listener);
      };
    },
  };
}
