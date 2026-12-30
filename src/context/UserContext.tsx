import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  ReactNode,
} from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Product, List, UserData } from '../types';
import { seenStoresKey } from '../lib/seenStoresKey';
import { sizePromptKey } from '../lib/sizePromptKey';
import { reportError } from '../lib/errorReporting';
import { keepUnreadableCopy, parseSavedItems, removeUnreadableCopies } from '../lib/savedItems';

export type AccountDataStatus = 'loading' | 'ready' | 'error';

/** The saved items of the signed-in account. Empty until they are loaded. */
interface UserValues {
  /** The signed-in account, or `null` when signed out. */
  accountId: string | null;
  /** `ready` once the signed-in account's saved items are loaded (or when signed out). */
  accountDataStatus: AccountDataStatus;
  subscribedStores: string[];
  favorites: Product[];
  /** The links of `favorites`, so a check does not search the list. */
  favoriteLinks: Set<string>;
  lists: List[];
  followingIds: Set<string>;
  /** True when some of the account's saved items could not be read at this load. */
  savedItemsDamaged: boolean;
  /** Counts writes of the saved items that failed. */
  failedSaves: number;
}

/** The functions keep their identity until the account changes, so a tap redraws no one through them. */
interface UserActions {
  /** Reads the saved items again after a failed load. */
  retryAccountData: () => void;
  toggleStoreSubscription: (storeName: string) => void;
  toggleFavorite: (product: Product) => void;
  followUser: (userId: string) => void;
  unfollowUser: (userId: string) => void;
  /** Returns the new list's id. */
  createList: (name: string) => string;
  deleteList: (listId: string) => void;
  addToList: (listId: string, product: Product) => void;
  removeFromList: (listId: string, product: Product) => void;
  /** Clears the account's saved stores, favorites and lists (memory and storage), e.g. after account deletion. */
  resetUserData: () => void;
}

interface UserContextType
  extends
    Omit<
      UserValues,
      'accountId' | 'favoriteLinks' | 'followingIds' | 'savedItemsDamaged' | 'failedSaves'
    >,
    UserActions {
  currentUserId: string | null;
  isFavorite: (product: Product) => boolean;
  isFollowing: (userId: string) => boolean;
}

/** Holds the current values, so a component can redraw only when the value it reads changes. */
function createUserStore(initial: UserValues) {
  let values = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => values,
    set: (next: UserValues) => {
      values = next;
    },
    notify: () => listeners.forEach((listener) => listener()),
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

const UserContext = createContext<UserContextType | undefined>(undefined);
// Neither of these two changes when the saved items change.
const UserStoreContext = createContext<ReturnType<typeof createUserStore> | undefined>(undefined);
const UserActionsContext = createContext<UserActions | undefined>(undefined);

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

interface AccountData {
  /** The account this data belongs to. `null` while no account's data is loaded. */
  owner: string | null;
  subscribedStores: string[];
  favorites: Product[];
  lists: List[];
  followingIds: Set<string>;
}

const emptyData = (): AccountData => ({
  owner: null,
  subscribedStores: ['AmericanEagle'],
  favorites: [],
  lists: [],
  followingIds: new Set(),
});

/**
 * Reads the account's saved data. The first account to sign in takes over the shared data.
 * Text that cannot be read is copied aside first; if that fails the load fails, so the next
 * save cannot replace the only copy.
 */
async function readAccountData(
  userId: string,
  isCurrent: () => boolean
): Promise<{ saved: Partial<AccountData>; damaged: boolean }> {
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
  if (raw === null) return { saved: {}, damaged: false };

  const { items, damaged } = parseSavedItems(raw);
  if (damaged) {
    reportError('Unreadable saved items', new Error('The saved items are damaged'));
    await keepUnreadableCopy(storageKey(userId), raw, isCurrent);
  }
  const favorites = items.favorites ?? [];
  return {
    saved: {
      subscribedStores: items.subscribedStores ?? ['AmericanEagle'],
      // Older versions saved favorites oldest first.
      favorites: items.favoritesNewestFirst ? favorites : [...favorites].reverse(),
      lists: items.lists ?? [],
    },
    damaged,
  };
}

interface UserProviderProps {
  /** The signed-in account, or `null` when signed out. */
  userId: string | null;
  children: ReactNode;
}

export const UserProvider = ({ userId, children }: UserProviderProps) => {
  const [data, setData] = useState<AccountData>(emptyData);
  const currentUserId: string | null = null;
  // Counts loads, so a slow read for an earlier account (or before a reset) is dropped.
  const loadSeq = useRef(0);
  const [failedFor, setFailedFor] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [damagedFor, setDamagedFor] = useState<string | null>(null);
  const [failedSaves, setFailedSaves] = useState(0);
  // The change that is not yet written to the phone.
  const unsaved = useRef<AccountData | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const writeNextAtOnce = useRef(false);

  // Another account's data is never shown, not even while the new account's data loads.
  const loaded = userId !== null && data.owner === userId;
  const accountDataStatus: AccountDataStatus =
    userId === null || loaded ? 'ready' : failedFor === userId ? 'error' : 'loading';
  const shown = useMemo(() => (loaded ? data : emptyData()), [loaded, data]);
  const favoriteLinks = useMemo(
    () => new Set(shown.favorites.map((p) => p.item_link)),
    [shown.favorites]
  );
  const savedItemsDamaged = loaded && damagedFor === userId;
  const values = useMemo<UserValues>(
    () => ({
      accountId: userId,
      accountDataStatus,
      subscribedStores: shown.subscribedStores,
      favorites: shown.favorites,
      favoriteLinks,
      lists: shown.lists,
      followingIds: shown.followingIds,
      savedItemsDamaged,
      failedSaves,
    }),
    [userId, accountDataStatus, shown, favoriteLinks, savedItemsDamaged, failedSaves]
  );

  // Set while drawing, so a component that mounts in the same pass reads the new values.
  const [store] = useState(() => createUserStore(values));
  store.set(values);
  useLayoutEffect(() => {
    store.notify();
  }, [store, values]);

  /** Writes the unsaved change now, if there is one. */
  const [flushSave] = useState(() => () => {
    if (saveTimer.current !== null) clearTimeout(saveTimer.current);
    saveTimer.current = null;
    const pending = unsaved.current;
    unsaved.current = null;
    if (pending === null || pending.owner === null) return;
    const userData: UserData = {
      subscribedStores: pending.subscribedStores,
      favorites: pending.favorites,
      lists: pending.lists,
      favoritesNewestFirst: true,
    };
    AsyncStorage.setItem(storageKey(pending.owner), JSON.stringify(userData)).catch((error) => {
      reportError('Error saving user data', error);
      // The next change writes everything again.
      setFailedSaves((n) => n + 1);
    });
  });

  // This effect is above the load effect, so a change made just before an account change is
  // pending when the load effect writes it.
  useEffect(() => {
    if (data.owner === null) return;
    unsaved.current = data;
    if (saveTimer.current !== null) clearTimeout(saveTimer.current);
    // In the background the app can be closed at any time, so do not wait there.
    if (writeNextAtOnce.current || AppState.currentState === 'background') {
      writeNextAtOnce.current = false;
      flushSave();
    } else {
      saveTimer.current = setTimeout(flushSave, SAVE_DELAY_MS);
    }
  }, [data, flushSave]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') flushSave();
    });
    return () => {
      subscription.remove();
      flushSave();
    };
  }, [flushSave]);

  useEffect(() => {
    // The earlier account's last change is written before anything is read.
    flushSave();
    const seq = ++loadSeq.current;
    setFailedFor(null);
    setDamagedFor(null);
    // Unload first, so an account that comes back is not edited before this read ends.
    setData(emptyData());
    if (userId === null) return;
    readAccountData(userId, () => seq === loadSeq.current)
      .then(({ saved, damaged }) => {
        if (seq !== loadSeq.current) return;
        setDamagedFor(damaged ? userId : null);
        setData({ ...emptyData(), ...saved, owner: userId });
      })
      .catch((error) => {
        reportError('Error loading user data', error);
        if (seq !== loadSeq.current) return;
        // Stay unloaded: no edits are accepted, so the saved data is not overwritten.
        setData(emptyData());
        setFailedFor(userId);
      });
  }, [userId, attempt, flushSave]);

  const actions = useMemo<UserActions>(() => {
    /** Changes the signed-in account's data. Does nothing while that data is not loaded. */
    const update = (change: (prev: AccountData) => Partial<AccountData>) => {
      setData((prev) =>
        userId !== null && prev.owner === userId ? { ...prev, ...change(prev) } : prev
      );
    };
    const setSubscribedStores = (change: (prev: string[]) => string[]) =>
      update((d) => ({ subscribedStores: change(d.subscribedStores) }));
    const setFavorites = (change: (prev: Product[]) => Product[]) =>
      update((d) => ({ favorites: change(d.favorites) }));
    const setLists = (change: (prev: List[]) => List[]) =>
      update((d) => ({ lists: change(d.lists) }));
    const setFollowingIds = (change: (prev: Set<string>) => Set<string>) =>
      update((d) => ({ followingIds: change(d.followingIds) }));

    return {
      retryAccountData: () => {
        setFailedFor(null);
        setAttempt((n) => n + 1);
      },
      resetUserData: () => {
        loadSeq.current++;
        if (userId === null) return;
        AsyncStorage.removeItem(seenStoresKey(userId)).catch((error) => {
          reportError('Error removing seen stores', error);
        });
        AsyncStorage.removeItem(sizePromptKey(userId)).catch((error) => {
          reportError('Error removing the size message flag', error);
        });
        removeSharedData(userId).catch((error) => {
          reportError('Error removing shared user data', error);
        });
        removeUnreadableCopies(storageKey(userId)).catch((error) => {
          reportError('Error removing copies of unreadable items', error);
        });
        setDamagedFor(null);
        // The account stays loaded: the save effect replaces its saved data with the defaults
        // at once, and later changes are saved too.
        writeNextAtOnce.current = true;
        setData({ ...emptyData(), owner: userId });
      },
      toggleStoreSubscription: (storeName) => {
        setSubscribedStores((prev) =>
          prev.includes(storeName) ? prev.filter((s) => s !== storeName) : [...prev, storeName]
        );
      },
      toggleFavorite: (product) => {
        setFavorites((prev) => {
          const exists = prev.some((p) => p.item_link === product.item_link);
          if (exists) {
            return prev.filter((p) => p.item_link !== product.item_link);
          }
          return [product, ...prev];
        });
      },
      followUser: (followedId) => {
        setFollowingIds((prev) => new Set(prev).add(followedId));
      },
      unfollowUser: (followedId) => {
        setFollowingIds((prev) => {
          const next = new Set(prev);
          next.delete(followedId);
          return next;
        });
      },
      createList: (name) => {
        const newList: List = {
          id: Date.now().toString(),
          name,
          products: [],
          createdAt: new Date().toISOString(),
        };
        setLists((prev) => [...prev, newList]);
        return newList.id;
      },
      deleteList: (listId) => {
        setLists((prev) => prev.filter((list) => list.id !== listId));
      },
      addToList: (listId, product) => {
        setLists((prev) =>
          prev.map((list) => {
            if (list.id === listId) {
              const exists = list.products.some((p) => p.item_link === product.item_link);
              if (!exists) {
                return { ...list, products: [...list.products, product] };
              }
            }
            return list;
          })
        );
      },
      removeFromList: (listId, product) => {
        setLists((prev) =>
          prev.map((list) => {
            if (list.id === listId) {
              return {
                ...list,
                products: list.products.filter((p) => p.item_link !== product.item_link),
              };
            }
            return list;
          })
        );
      },
    };
  }, [userId]);

  const context = useMemo<UserContextType>(
    () => ({
      ...actions,
      accountDataStatus: values.accountDataStatus,
      subscribedStores: values.subscribedStores,
      favorites: values.favorites,
      lists: values.lists,
      currentUserId,
      isFavorite: (product) => values.favoriteLinks.has(product.item_link),
      isFollowing: (followedId) => values.followingIds.has(followedId),
    }),
    [actions, values, currentUserId]
  );

  return (
    <UserStoreContext.Provider value={store}>
      <UserActionsContext.Provider value={actions}>
        <UserContext.Provider value={context}>{children}</UserContext.Provider>
      </UserActionsContext.Provider>
    </UserStoreContext.Provider>
  );
};

/**
 * All saved items and functions. The component redraws after every change, so a product tile or a
 * whole screen reads one value with the hooks below instead.
 */
export const useUser = () => {
  const context = useContext(UserContext);
  if (!context) {
    throw new Error('useUser must be used within UserProvider');
  }
  return context;
};

/** One saved value. `select` must return a value from `values` or a primitive, never a new object. */
export function useUserSelector<T>(select: (values: UserValues) => T): T {
  const store = useContext(UserStoreContext);
  if (!store) {
    throw new Error('useUserSelector must be used within UserProvider');
  }
  return useSyncExternalStore(store.subscribe, () => select(store.get()));
}

export function useUserActions() {
  const actions = useContext(UserActionsContext);
  if (!actions) {
    throw new Error('useUserActions must be used within UserProvider');
  }
  return actions;
}

export const useIsFavorite = (link: string) =>
  useUserSelector((values) => values.favoriteLinks.has(link));

export const useSubscribedStores = () => useUserSelector((values) => values.subscribedStores);
