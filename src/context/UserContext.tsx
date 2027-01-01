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
import { Product, List } from '../types';
import { seenStoresKey } from '../lib/seenStoresKey';
import { sizePromptKey } from '../lib/sizePromptKey';
import { reportError } from '../lib/errorReporting';
import {
  createPhoneSavedItemsStore,
  emptySavedData,
  newListId,
  SavedData,
  SavedItemsStore,
} from '../lib/savedItems';
import type { AccountAction } from './AccountRequestContext';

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
  /** True when some of the account's saved items could not be read at this load. */
  savedItemsDamaged: boolean;
  /** Counts writes of the saved items that failed. */
  failedSaves: number;
  /** Counts the times that changes could not be sent to the account. */
  unsentChanges: number;
  /** Counts the changes that the account refused. */
  refusedChanges: number;
}

/** The functions keep their identity until the account changes, so a tap redraws no one through them. */
interface UserActions {
  /**
   * For what needs an account and has no action here: true when signed in. Signed out, it asks the
   * user to sign in and returns false. The actions below do the same check themselves.
   */
  requireAccount: (action: AccountAction) => boolean;
  /** Reads the saved items again after a failed load. */
  retryAccountData: () => void;
  toggleStoreSubscription: (storeName: string) => void;
  toggleFavorite: (product: Product) => void;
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
      | 'accountId'
      | 'favoriteLinks'
      | 'savedItemsDamaged'
      | 'failedSaves'
      | 'unsentChanges'
      | 'refusedChanges'
    >,
    UserActions {
  isFavorite: (product: Product) => boolean;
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

export { SAVE_DELAY_MS } from '../lib/savedItems';

interface AccountData extends SavedData {
  /** The account this data belongs to. `null` while no account's data is loaded. */
  owner: string | null;
}

const emptyData = (): AccountData => ({ ...emptySavedData(), owner: null });
/** A signed-out user follows no store, so no default store narrows their feed. */
const signedOutData = (): AccountData => ({ ...emptyData(), subscribedStores: [] });

interface UserProviderProps {
  /** The signed-in account, or `null` when signed out. */
  userId: string | null;
  /** Where the saved items are kept: the phone, unless given. Read when the provider mounts. */
  savedItemsStore?: SavedItemsStore;
  /** Called when a signed-out user does something that needs an account. Nothing is kept. */
  onNeedsAccount?: (action: AccountAction) => void;
  children: ReactNode;
}

export const UserProvider = ({ userId, savedItemsStore, onNeedsAccount, children }: UserProviderProps) => {
  const [savedItems] = useState(() => savedItemsStore ?? createPhoneSavedItemsStore());
  const [data, setData] = useState<AccountData>(emptyData);
  // Counts loads, so a slow read for an earlier account (or before a reset) is dropped.
  const loadSeq = useRef(0);
  const [failedFor, setFailedFor] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [damagedFor, setDamagedFor] = useState<string | null>(null);
  const [failedSaves, setFailedSaves] = useState(0);
  const [unsentChanges, setUnsentChanges] = useState(0);
  const [refusedChanges, setRefusedChanges] = useState(0);
  // Another account's data is never shown, not even while the new account's data loads.
  const loaded = userId !== null && data.owner === userId;
  const accountDataStatus: AccountDataStatus =
    userId === null || loaded ? 'ready' : failedFor === userId ? 'error' : 'loading';
  const shown = useMemo(
    () => (userId === null ? signedOutData() : loaded ? data : emptyData()),
    [userId, loaded, data]
  );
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
      savedItemsDamaged,
      failedSaves,
      unsentChanges,
      refusedChanges,
    }),
    [
      userId,
      accountDataStatus,
      shown,
      favoriteLinks,
      savedItemsDamaged,
      failedSaves,
      unsentChanges,
      refusedChanges,
    ]
  );

  // Set while drawing, so a component that mounts in the same pass reads the new values.
  const [store] = useState(() => createUserStore(values));
  store.set(values);
  useLayoutEffect(() => {
    store.notify();
  }, [store, values]);

  useEffect(() => savedItems.onSaveFailed(() => setFailedSaves((n) => n + 1)), [savedItems]);
  useEffect(() => savedItems.onNotSent?.(() => setUnsentChanges((n) => n + 1)), [savedItems]);
  useEffect(() => savedItems.onRefused?.(() => setRefusedChanges((n) => n + 1)), [savedItems]);
  useEffect(
    () =>
      savedItems.onItemsChanged?.((owner, items) =>
        setData((prev) => (prev.owner === owner ? { ...prev, ...items } : prev))
      ),
    [savedItems]
  );

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') savedItems.refresh?.();
      else savedItems.flush();
    });
    return () => subscription.remove();
  }, [savedItems]);

  useEffect(() => {
    const seq = ++loadSeq.current;
    setFailedFor(null);
    setDamagedFor(null);
    // Unload first, so an account that comes back is not edited before this read ends.
    setData(emptyData());
    if (userId === null) return;
    savedItems
      .load(userId)
      .then((result) => {
        if (result === null || seq !== loadSeq.current) return;
        setDamagedFor(result.damaged ? userId : null);
        // The items can be newer than the result when the account answered in between.
        setData({ ...emptyData(), ...(savedItems.items(userId) ?? result.items), owner: userId });
      })
      .catch((error) => {
        reportError('Error loading user data', error);
        if (seq !== loadSeq.current) return;
        // Stay unloaded: no edits are accepted, so the saved data is not overwritten.
        setData(emptyData());
        setFailedFor(userId);
      });
    // Saves the account's last change when the account changes or the provider is removed.
    return () => savedItems.close();
  }, [userId, attempt, savedItems]);

  const actions = useMemo<UserActions>(() => {
    /** Changes the signed-in account's data. Does nothing while that data is not loaded. */
    const update = (change: (prev: AccountData) => Partial<AccountData>) => {
      setData((prev) =>
        userId !== null && prev.owner === userId ? { ...prev, ...change(prev) } : prev
      );
    };
    /** Shows what an action of the store left. */
    const show = (items: SavedData | null) => {
      if (items !== null) update(() => items);
    };

    const requireAccount = (action: AccountAction) => {
      if (userId !== null) return true;
      onNeedsAccount?.(action);
      return false;
    };

    return {
      requireAccount,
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
        setDamagedFor(null);
        // The account stays loaded with the defaults, and later changes are saved too.
        setData({ ...emptyData(), ...savedItems.clear(userId), owner: userId });
      },
      toggleStoreSubscription: (storeName) => {
        if (userId === null) {
          onNeedsAccount?.({ kind: 'follow', store: storeName });
          return;
        }
        const followed = savedItems.items(userId)?.subscribedStores.includes(storeName);
        show(
          followed
            ? savedItems.unfollowStore(userId, storeName)
            : savedItems.followStore(userId, storeName)
        );
      },
      toggleFavorite: (product) => {
        if (userId === null) {
          onNeedsAccount?.({ kind: 'favorite', product });
          return;
        }
        const saved = savedItems
          .items(userId)
          ?.favorites.some((p) => p.item_link === product.item_link);
        show(
          saved
            ? savedItems.removeFavorite(userId, product)
            : savedItems.addFavorite(userId, product)
        );
      },
      createList: (name) => {
        const newList: List = {
          id: newListId(),
          name,
          products: [],
          createdAt: new Date().toISOString(),
        };
        if (requireAccount({ kind: 'lists' })) show(savedItems.createList(userId!, newList));
        return newList.id;
      },
      deleteList: (listId) => {
        if (userId !== null) show(savedItems.deleteList(userId, listId));
      },
      addToList: (listId, product) => {
        if (requireAccount({ kind: 'lists', product })) show(savedItems.addToList(userId!, listId, product));
      },
      removeFromList: (listId, product) => {
        if (userId !== null) show(savedItems.removeFromList(userId, listId, product));
      },
    };
  }, [userId, savedItems, onNeedsAccount]);

  const context = useMemo<UserContextType>(
    () => ({
      ...actions,
      accountDataStatus: values.accountDataStatus,
      subscribedStores: values.subscribedStores,
      favorites: values.favorites,
      lists: values.lists,
      isFavorite: (product) => values.favoriteLinks.has(product.item_link),
    }),
    [actions, values]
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

export const useIsSignedOut = () => useUserSelector((values) => values.accountId === null);
