/**
 * Keeps the saved items in the signed-in account, with a copy on the phone for a fast start and for
 * use without a network.
 *
 * Each action is saved on its own, so one phone does not undo the changes of another. The account
 * wins: at each refresh the phone's copy is replaced by the account's items, and only the changes
 * that this phone has not sent yet are applied again. So an item removed on one phone leaves the
 * others too. The one exception is the first copy of items that were saved on the phone alone: all
 * of them are added, because a removal cannot be told apart from an item that was never sent.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { List, Product } from '../types';
import { normalizeProduct, ProductTagRow } from '../utils/normalizeProduct';
import { reportError } from './errorReporting';
import {
  emptySavedData,
  keepUnreadableCopy,
  readPhoneItems,
  removePhoneCopies,
  removePhoneItems,
  SavedData,
  SavedItemsStore,
} from './savedItems';
import { supabase } from './supabase';
import { withTimeout } from './withTimeout';

/** One change that the account still has to get. */
type Change =
  | { kind: 'follow' | 'unfollow'; store: string }
  | { kind: 'favorite'; product: Product; at: string }
  | { kind: 'unfavorite'; link: string }
  | { kind: 'createList'; id: string; name: string; at: string }
  | { kind: 'deleteList'; id: string }
  | { kind: 'addItem'; listId: string; product: Product; at: string }
  | { kind: 'removeItem'; listId: string; link: string };

/** What the phone keeps for one account. */
interface Saved {
  /** The account's items as last known. */
  base: SavedData;
  /** Changes that are not sent yet, oldest first. */
  queue: Change[];
  /** Changes that the account refused. They stay on this phone and are tried again at a load. */
  kept: Change[];
  /** True while the items that were saved on the phone alone are still there. */
  phoneItems: boolean;
}

interface Account {
  userId: string;
  saved: Saved;
  /** The items last given out. */
  shown: SavedData;
  closed: boolean;
  running: Promise<void> | null;
  wantsRead: boolean;
  toldNotSent: boolean;
  toldNotRead: boolean;
  retry: ReturnType<typeof setTimeout> | null;
}

export const RETRY_DELAY_MS = 30_000;
const REQUEST_TIMEOUT_MS = 15_000;
/** The most rows that the database gives in one answer. */
const PAGE_SIZE = 1000;
/** The links of one price request are part of its address, which has a size limit. */
const MAX_LINKS_LENGTH = 8000;

const accountKey = (userId: string) => `@mall_e_account_items:${userId}`;

const noData = (): SavedData => ({ subscribedStores: [], favorites: [], lists: [] });

const without = (products: Product[], link: string) => products.filter((p) => p.item_link !== link);
const has = (products: Product[], link: string) => products.some((p) => p.item_link === link);

/** The account keeps the price at the time of the save, so the phone does too. */
const asSaved = (product: Product): Product => ({ ...product, saved_price: product.price });

function apply(data: SavedData, change: Change): SavedData {
  const { subscribedStores: stores, favorites, lists } = data;
  const editList = (listId: string, edit: (products: Product[]) => Product[]): SavedData => ({
    ...data,
    lists: lists.map((l) => (l.id === listId ? { ...l, products: edit(l.products) } : l)),
  });
  switch (change.kind) {
    case 'follow':
      return stores.includes(change.store)
        ? data
        : { ...data, subscribedStores: [...stores, change.store] };
    case 'unfollow':
      return { ...data, subscribedStores: stores.filter((s) => s !== change.store) };
    case 'favorite':
      return has(favorites, change.product.item_link)
        ? data
        : { ...data, favorites: [asSaved(change.product), ...favorites] };
    case 'unfavorite':
      return { ...data, favorites: without(favorites, change.link) };
    case 'createList': {
      if (lists.some((l) => l.id === change.id)) return data;
      const list: List = { id: change.id, name: change.name, products: [], createdAt: change.at };
      return { ...data, lists: [...lists, list] };
    }
    case 'deleteList':
      return { ...data, lists: lists.filter((l) => l.id !== change.id) };
    case 'addItem':
      return editList(change.listId, (products) =>
        has(products, change.product.item_link) ? products : [...products, asSaved(change.product)]
      );
    case 'removeItem':
      return editList(change.listId, (products) => without(products, change.link));
  }
}

/** True when `later` takes back what `earlier` added. */
function takesBack(later: Change, earlier: Change): boolean {
  switch (later.kind) {
    case 'unfollow':
      return earlier.kind === 'follow' && earlier.store === later.store;
    case 'unfavorite':
      return earlier.kind === 'favorite' && earlier.product.item_link === later.link;
    case 'deleteList':
      return (
        (earlier.kind === 'createList' && earlier.id === later.id) ||
        (earlier.kind === 'addItem' && earlier.listId === later.id)
      );
    case 'removeItem':
      return (
        earlier.kind === 'addItem' &&
        earlier.listId === later.listId &&
        earlier.product.item_link === later.link
      );
    default:
      return false;
  }
}

/**
 * The same list always gets the same id, so a copy that runs again, or runs on a second phone that
 * holds a restored backup, does not add the list twice.
 */
function phoneListId(userId: string, list: List): string {
  const text = `${userId}|${list.id}|${list.createdAt}`;
  const hex = [1, 2, 3, 4]
    .map((seed) => {
      let hash = 0x811c9dc5 ^ seed;
      for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
      return (hash >>> 0).toString(16).padStart(8, '0');
    })
    .join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** The changes that put the items of an older version into the account. */
function copyOf(userId: string, items: SavedData): Change[] {
  const now = Date.now();
  // One millisecond apart, so the account keeps the order.
  const times = (count: number) =>
    Array.from({ length: count }, (_, i) => new Date(now - count + i).toISOString());
  const oldestFirst = [...items.favorites].reverse();
  const favoriteTimes = times(oldestFirst.length);
  return [
    ...items.subscribedStores.map((store): Change => ({ kind: 'follow', store })),
    ...oldestFirst.map(
      (product, i): Change => ({ kind: 'favorite', product, at: favoriteTimes[i] })
    ),
    ...items.lists.flatMap((list): Change[] => {
      const id = phoneListId(userId, list);
      const created = new Date(list.createdAt);
      const at = Number.isNaN(created.getTime()) ? new Date(now) : created;
      const productTimes = times(list.products.length);
      return [
        { kind: 'createList', id, name: list.name.trim() || 'List', at: at.toISOString() },
        ...list.products.map(
          (product, i): Change => ({ kind: 'addItem', listId: id, product, at: productTimes[i] })
        ),
      ];
    }),
  ];
}

const cut = (value: string, length: number) => Array.from(value).slice(0, length).join('');

const byteLength = (value: string) =>
  encodeURIComponent(value).replace(/%[0-9A-F]{2}/g, '.').length;

/** The small copy of a product that the account keeps, cut to what the database takes. */
const columns = (product: Product) => ({
  item_link: product.item_link,
  item_name: cut(product.item_name, 300),
  item_image_link:
    byteLength(product.item_image_link) <= 1024 ? product.item_image_link : null,
  store: cut(product.store, 100),
  price_text: cut(product.price, 50),
});

interface Answer<T> {
  data: T | null;
  error: { message: string; code?: string } | null;
}

/** An error that the same request would get again. */
class Refused extends Error {}

async function request<T>(query: PromiseLike<Answer<T>>): Promise<T | null> {
  const { data, error } = await withTimeout(
    Promise.resolve(query),
    REQUEST_TIMEOUT_MS,
    'The request took too long'
  );
  if (!error) return data;
  // Bad data, a broken rule or a row that may not be written. Anything else can pass later.
  if (/^(22|23)|^42501$/.test(error.code ?? '')) throw new Refused(error.message);
  throw new Error(error.message);
}

async function allRows<T>(
  page: (from: number, to: number) => PromiseLike<Answer<T[]>>
): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const next = (await request(page(rows.length, rows.length + PAGE_SIZE - 1))) ?? [];
    rows.push(...next);
    if (next.length < PAGE_SIZE) return rows;
  }
}

type Client = typeof supabase;

function send(client: Client, userId: string, change: Change) {
  const once = (onConflict: string) => ({ onConflict, ignoreDuplicates: true });
  switch (change.kind) {
    case 'follow':
      return client
        .from('store_favorites')
        .upsert({ user_id: userId, store_name: change.store }, once('user_id,store_name'));
    case 'unfollow':
      return client
        .from('store_favorites')
        .delete()
        .eq('user_id', userId)
        .eq('store_name', change.store);
    case 'favorite':
      return client
        .from('product_favorites')
        .upsert(
          { user_id: userId, ...columns(change.product), created_at: change.at },
          once('user_id,item_link')
        );
    case 'unfavorite':
      return client
        .from('product_favorites')
        .delete()
        .eq('user_id', userId)
        .eq('item_link', change.link);
    case 'createList':
      return client
        .from('lists')
        .upsert(
          { id: change.id, user_id: userId, name: cut(change.name, 100), created_at: change.at },
          once('id')
        );
    case 'deleteList':
      return client.from('lists').delete().eq('user_id', userId).eq('id', change.id);
    case 'addItem':
      return client
        .from('list_items')
        .upsert(
          { list_id: change.listId, ...columns(change.product), created_at: change.at },
          once('list_id,item_link')
        );
    case 'removeItem':
      return client
        .from('list_items')
        .delete()
        .eq('list_id', change.listId)
        .eq('item_link', change.link);
  }
}

interface ItemRow {
  item_link: string;
  item_name: string;
  item_image_link: string | null;
  store: string;
  price_text: string | null;
}

const ITEM_COLUMNS = 'item_link, item_name, item_image_link, store, price_text';

const CATALOG_COLUMNS =
  'item_link, item_name, item_image_link, item_image_links, item_descriptions, store, price_text, price_amount, original_price_amount, on_sale, color_name, style_group_id, product_tags(tags(id, name))';

function linkGroups(links: string[]): string[][] {
  const groups: string[][] = [];
  let length = MAX_LINKS_LENGTH;
  for (const link of links) {
    const size = encodeURIComponent(link).length + 3;
    if (length + size > MAX_LINKS_LENGTH) {
      groups.push([]);
      length = 0;
    }
    groups[groups.length - 1].push(link);
    length += size;
  }
  return groups;
}

/**
 * The catalog's products for `links`. A link that is in `asked` and not in `found` left the catalog.
 * A request that fails leaves its links out of both.
 */
async function readCatalog(client: Client, links: string[]) {
  const asked = new Set<string>();
  const found = new Map<string, Product>();
  await Promise.all(
    linkGroups(links).map(async (group) => {
      try {
        const rows = await request(
          client.from('products').select(CATALOG_COLUMNS).in('item_link', group)
        );
        for (const row of rows ?? []) {
          const tags: ProductTagRow[] = row.product_tags.flatMap((t) => (t.tags ? [t.tags] : []));
          const product = normalizeProduct({
            ...row,
            price: row.price_amount,
            original_price: row.original_price_amount,
            tags,
          });
          if (product) found.set(row.item_link, { ...product, item_link: row.item_link });
        }
        group.forEach((link) => asked.add(link));
      } catch (error) {
        reportError('Error reading current prices', error);
      }
    })
  );
  return { asked, found };
}

/** Reads the account's items, with the catalog's current prices. `known` fills what is not read. */
async function readAccount(client: Client, userId: string, known: SavedData): Promise<SavedData> {
  const stores = await allRows<{ store_name: string }>((from, to) =>
    client
      .from('store_favorites')
      .select('store_name')
      .eq('user_id', userId)
      .order('created_at')
      .order('store_name')
      .range(from, to)
  );
  const favorites = await allRows<ItemRow>((from, to) =>
    client
      .from('product_favorites')
      .select(ITEM_COLUMNS)
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .order('item_link')
      .range(from, to)
  );
  const lists = await allRows<{ id: string; name: string; created_at: string }>((from, to) =>
    client
      .from('lists')
      .select('id, name, created_at')
      .eq('user_id', userId)
      .order('created_at')
      .order('id')
      .range(from, to)
  );
  const listItems =
    lists.length === 0
      ? []
      : await allRows<ItemRow & { list_id: string }>((from, to) =>
          client
            .from('list_items')
            .select(`list_id, ${ITEM_COLUMNS}`)
            .in('list_id', lists.map((l) => l.id))
            .order('created_at')
            .order('item_link')
            .order('list_id')
            .range(from, to)
        );

  const links = [...new Set([...favorites, ...listItems].map((row) => row.item_link))];
  const { asked, found } = await readCatalog(client, links);
  const before = new Map(
    [...known.favorites, ...known.lists.flatMap((l) => l.products)].map((p) => [p.item_link, p])
  );
  const toProduct = (row: ItemRow): Product => {
    // The catalog gives the current price; the row has the price from the first save.
    // Always set, so a row with no price does not take the one that another row left in `before`.
    const saved = { saved_price: row.price_text ?? undefined };
    const current = found.get(row.item_link);
    if (current) return { ...current, ...saved };
    const last = before.get(row.item_link) ?? {
      store: row.store,
      item_name: row.item_name,
      item_image_link: row.item_image_link ?? '',
      item_link: row.item_link,
      price: row.price_text ?? '',
      tags: [],
    };
    return { ...last, ...saved, ...(asked.has(row.item_link) ? { unavailable: true } : {}) };
  };

  return {
    subscribedStores: stores.map((s) => s.store_name),
    favorites: favorites.map(toProduct),
    lists: lists.map((list) => ({
      id: list.id,
      name: list.name,
      createdAt: list.created_at,
      products: listItems.filter((i) => i.list_id === list.id).map(toProduct),
    })),
  };
}

/** A new account follows one store until its setup is done. */
async function isNewAccount(client: Client, userId: string): Promise<boolean> {
  const profile = await request<{ onboarded_at: string | null }>(
    client.from('profiles').select('onboarded_at').eq('id', userId).maybeSingle()
  );
  return profile?.onboarded_at == null;
}

export function createAccountSavedItemsStore(client: Client = supabase): SavedItemsStore {
  let account: Account | null = null;
  // Counts loads, so a slow read for an earlier account (or before a reset) is dropped.
  let generation = 0;
  const saveFailed = new Set<() => void>();
  const notSent = new Set<() => void>();
  const refused = new Set<() => void>();
  const changed = new Set<(userId: string, items: SavedData) => void>();

  const listen = <T>(listeners: Set<T>, listener: T) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  const newAccount = (userId: string, saved: Saved): Account => {
    const next: Account = {
      userId,
      saved,
      shown: noData(),
      closed: false,
      running: null,
      wantsRead: false,
      toldNotSent: false,
      toldNotRead: false,
      retry: null,
    };
    view(next);
    return next;
  };

  /** The items to show. A part that did not change keeps its identity, so nothing redraws for it. */
  function view(of: Account): boolean {
    const next = [...of.saved.kept, ...of.saved.queue].reduce(apply, of.saved.base);
    const same = (key: keyof SavedData) =>
      JSON.stringify(next[key]) === JSON.stringify(of.shown[key]);
    const keys = ['subscribedStores', 'favorites', 'lists'] as const;
    if (keys.every(same)) return false;
    of.shown = {
      subscribedStores: same('subscribedStores')
        ? of.shown.subscribedStores
        : next.subscribedStores,
      favorites: same('favorites') ? of.shown.favorites : next.favorites,
      lists: same('lists') ? of.shown.lists : next.lists,
    };
    return true;
  }

  const persist = (of: Account) => {
    if (of.closed) return;
    AsyncStorage.setItem(accountKey(of.userId), JSON.stringify(of.saved)).catch((error) => {
      reportError('Error saving user data', error);
      saveFailed.forEach((listener) => listener());
    });
  };

  const close = (of: Account) => {
    of.closed = true;
    if (of.retry !== null) clearTimeout(of.retry);
  };

  /** Sends the waiting changes and, when asked, reads the account. Throws when it cannot. */
  async function pass(of: Account, read: boolean) {
    const { data, error } = await client.auth.getSession();
    // Never send one account's changes while another is signed in.
    if (error || data.session?.user.id !== of.userId) throw new Error('No session for the account');
    while (!of.closed && of.saved.queue.length > 0) {
      const change = of.saved.queue[0];
      let accepted = true;
      try {
        await request(send(client, of.userId, change));
      } catch (failure) {
        if (!(failure instanceof Refused)) throw failure;
        reportError('The account refused a change', failure);
        accepted = false;
      }
      if (of.closed) return;
      const later = of.saved.queue.slice(1);
      of.saved = {
        ...of.saved,
        base: accepted ? apply(of.saved.base, change) : of.saved.base,
        kept:
          accepted || later.some((next) => takesBack(next, change))
            ? of.saved.kept
            : [...of.saved.kept, change],
        queue: later,
      };
      persist(of);
      if (!accepted) refused.forEach((listener) => listener());
      else of.toldNotSent = false;
    }
    if (of.closed) return;
    // The phone's own items go only when the account has all of them.
    if (of.saved.phoneItems && of.saved.kept.length === 0) {
      await removePhoneItems(of.userId);
      of.saved = { ...of.saved, phoneItems: false };
      persist(of);
    }
    if (!read) return;
    const base = await readAccount(client, of.userId, of.shown);
    of.toldNotRead = false;
    if (of.closed) return;
    const listIds = new Set(base.lists.map((l) => l.id));
    for (const change of [...of.saved.kept, ...of.saved.queue]) {
      if (change.kind === 'createList') listIds.add(change.id);
    }
    of.saved = {
      ...of.saved,
      base,
      // A list that was deleted on another phone stays deleted.
      kept: of.saved.kept.filter((c) => c.kind !== 'addItem' || listIds.has(c.listId)),
    };
    persist(of);
    if (view(of)) changed.forEach((listener) => listener(of.userId, of.shown));
  }

  async function passes(of: Account) {
    try {
      do {
        const read = of.wantsRead;
        of.wantsRead = false;
        await pass(of, read);
      } while (!of.closed && (of.wantsRead || of.saved.queue.length > 0));
    } finally {
      of.running = null;
    }
  }

  const run = (of: Account, read: boolean) => {
    of.wantsRead ||= read;
    of.running ??= passes(of);
    return of.running;
  };

  /** Sends and reads in the background, and tries again later when that fails. */
  const sync = (of: Account, read: boolean) => {
    if (of.retry !== null) clearTimeout(of.retry);
    of.retry = null;
    run(of, read).catch((error) => {
      if (of.closed) return;
      if (of.saved.queue.length > 0 && !of.toldNotSent) {
        of.toldNotSent = true;
        reportError('Error sending saved items', error);
        notSent.forEach((listener) => listener());
      } else if (of.saved.queue.length === 0 && !of.toldNotRead) {
        of.toldNotRead = true;
        reportError('Error reading saved items', error);
      }
      if (of.retry !== null) clearTimeout(of.retry);
      of.retry = setTimeout(() => sync(of, true), RETRY_DELAY_MS);
    });
  };

  const act = (userId: string, change: Change) => {
    if (account?.userId !== userId) return null;
    const { saved } = account;
    account.saved = {
      ...saved,
      queue: [...saved.queue, change],
      kept: saved.kept.filter((earlier) => !takesBack(change, earlier)),
    };
    view(account);
    persist(account);
    sync(account, false);
    return account.shown;
  };

  const unload = () => {
    if (account) close(account);
    account = null;
    return ++generation;
  };

  /** The phone's record of the account, or null when there is none that can be read. */
  async function readSaved(userId: string, isCurrent: () => boolean): Promise<Saved | null> {
    const key = accountKey(userId);
    const raw = await AsyncStorage.getItem(key);
    if (raw === null) return null;
    try {
      const saved = JSON.parse(raw) as Saved;
      const arrays = [
        saved.base.subscribedStores,
        saved.base.favorites,
        saved.base.lists,
        saved.queue,
        saved.kept,
      ];
      if (arrays.every(Array.isArray)) return saved;
    } catch {
      // Handled below, like a record with missing parts.
    }
    reportError('Unreadable saved items', new Error('The record of the account is damaged'));
    await keepUnreadableCopy(key, raw, isCurrent);
    return null;
  }

  return {
    async load(userId) {
      const mine = unload();
      const isCurrent = () => mine === generation;
      let damaged = false;
      let saved = await readSaved(userId, isCurrent);
      if (!isCurrent()) return null;
      if (saved) {
        saved = { ...saved, queue: [...saved.kept, ...saved.queue], kept: [] };
      } else {
        const phone = await readPhoneItems(userId, isCurrent);
        if (!isCurrent()) return null;
        damaged = phone?.damaged ?? false;
        saved = {
          base: noData(),
          queue: phone ? copyOf(userId, phone.items) : [],
          kept: [],
          phoneItems: phone !== null,
        };
        if (!phone) {
          // Nothing to show from the phone, so the account has to answer first.
          if (await isNewAccount(client, userId)) {
            saved.queue = emptySavedData().subscribedStores.map((store) => ({
              kind: 'follow',
              store,
            }));
          }
          if (!isCurrent()) return null;
          const first = newAccount(userId, saved);
          // Loaded only when the account answered, so a failed load accepts no changes.
          await run(first, true);
          if (!isCurrent()) return null;
          account = first;
          persist(first);
          return { items: first.shown, damaged };
        }
      }
      if (!isCurrent()) return null;
      const next = newAccount(userId, saved);
      account = next;
      persist(next);
      sync(next, true);
      return { items: next.shown, damaged };
    },
    items: (userId) => (account?.userId === userId ? account.shown : null),
    followStore: (userId, store) => act(userId, { kind: 'follow', store }),
    unfollowStore: (userId, store) => act(userId, { kind: 'unfollow', store }),
    addFavorite: (userId, product) =>
      act(userId, { kind: 'favorite', product, at: new Date().toISOString() }),
    removeFavorite: (userId, product) =>
      act(userId, { kind: 'unfavorite', link: product.item_link }),
    createList: (userId, list) =>
      act(userId, { kind: 'createList', id: list.id, name: list.name, at: list.createdAt }),
    deleteList: (userId, listId) => act(userId, { kind: 'deleteList', id: listId }),
    addToList: (userId, listId, product) =>
      act(userId, { kind: 'addItem', listId, product, at: new Date().toISOString() }),
    removeFromList: (userId, listId, product) =>
      act(userId, { kind: 'removeItem', listId, link: product.item_link }),
    clear(userId) {
      generation++;
      if (account) close(account);
      const empty = emptySavedData();
      account = newAccount(userId, { base: empty, queue: [], kept: [], phoneItems: false });
      Promise.all([
        AsyncStorage.removeItem(accountKey(userId)),
        removePhoneItems(userId),
        removePhoneCopies(userId),
      ]).catch((error) => {
        reportError('Error removing saved items', error);
      });
      return account.shown;
    },
    flush: () => {
      if (account && account.saved.queue.length > 0) sync(account, false);
    },
    refresh: () => {
      if (account) sync(account, true);
    },
    close: () => {
      unload();
    },
    onSaveFailed: (listener) => listen(saveFailed, listener),
    onNotSent: (listener) => listen(notSent, listener),
    onRefused: (listener) => listen(refused, listener),
    onItemsChanged: (listener) => listen(changed, listener),
  };
}
