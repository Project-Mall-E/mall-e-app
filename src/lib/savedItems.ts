import AsyncStorage from '@react-native-async-storage/async-storage';
import { List, Product, UserData } from '../types';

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

export interface SavedItems {
  /** The parts that could be read. A part that is missing or unusable is left out. */
  items: Partial<UserData>;
  /** True when some of the saved text could not be read. */
  damaged: boolean;
}

/** Reads the saved text of one account. */
export function parseSavedItems(raw: string): SavedItems {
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
export async function removeUnreadableCopies(key: string) {
  const prefix = copyPrefix(key);
  const keys = await AsyncStorage.getAllKeys();
  const copies = keys.filter((k) => k === prefix || k.startsWith(`${prefix}:`));
  if (copies.length > 0) await AsyncStorage.multiRemove(copies);
}
