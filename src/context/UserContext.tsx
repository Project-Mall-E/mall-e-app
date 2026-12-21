import React, { createContext, useContext, useState, useEffect, useCallback, useRef, ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Product, List, UserData } from '../types';

export type AccountDataStatus = 'loading' | 'ready' | 'error';

interface UserContextType {
  /** `ready` once the signed-in account's saved items are loaded (or when signed out). */
  accountDataStatus: AccountDataStatus;
  /** Reads the saved items again after a failed load. */
  retryAccountData: () => void;
  subscribedStores: string[];
  favorites: Product[];
  lists: List[];
  currentUserId: string | null;
  toggleStoreSubscription: (storeName: string) => void;
  toggleFavorite: (product: Product) => void;
  isFavorite: (product: Product) => boolean;
  followUser: (userId: string) => void;
  unfollowUser: (userId: string) => void;
  isFollowing: (userId: string) => boolean;
  /** Returns the new list's id. */
  createList: (name: string) => string;
  deleteList: (listId: string) => void;
  addToList: (listId: string, product: Product) => void;
  removeFromList: (listId: string, product: Product) => void;
  /** Clears the account's saved stores, favorites and lists (memory and storage), e.g. after account deletion. */
  resetUserData: () => void;
}

const UserContext = createContext<UserContextType | undefined>(undefined);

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

/** Reads the account's saved data. The first account to sign in takes over the shared data. */
async function readAccountData(
  userId: string,
  isCurrent: () => boolean
): Promise<Partial<AccountData>> {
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
        console.error('Error removing shared user data:', error);
      });
    }
  }
  if (raw === null) return {};

  try {
    const saved: UserData = JSON.parse(raw);
    const favorites = saved.favorites || [];
    return {
      subscribedStores: saved.subscribedStores || ['AmericanEagle'],
      // Older versions saved favorites oldest first.
      favorites: saved.favoritesNewestFirst ? favorites : [...favorites].reverse(),
      lists: saved.lists || [],
    };
  } catch (error) {
    console.error('Error parsing user data:', error);
    return {};
  }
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

  // Another account's data is never shown, not even while the new account's data loads.
  const loaded = userId !== null && data.owner === userId;
  const { subscribedStores, favorites, lists, followingIds } = loaded ? data : emptyData();
  const accountDataStatus: AccountDataStatus =
    userId === null || loaded ? 'ready' : failedFor === userId ? 'error' : 'loading';
  const retryAccountData = () => {
    setFailedFor(null);
    setAttempt((n) => n + 1);
  };

  useEffect(() => {
    const seq = ++loadSeq.current;
    setFailedFor(null);
    // Unload first, so an account that comes back is not edited before this read ends.
    setData(emptyData());
    if (userId === null) return;
    readAccountData(userId, () => seq === loadSeq.current)
      .then((saved) => {
        if (seq !== loadSeq.current) return;
        setData({ ...emptyData(), ...saved, owner: userId });
      })
      .catch((error) => {
        console.error('Error loading user data:', error);
        if (seq !== loadSeq.current) return;
        // Stay unloaded: no edits are accepted, so the saved data is not overwritten.
        setData(emptyData());
        setFailedFor(userId);
      });
  }, [userId, attempt]);

  useEffect(() => {
    if (data.owner === null) return;
    const userData: UserData = {
      subscribedStores: data.subscribedStores,
      favorites: data.favorites,
      lists: data.lists,
      favoritesNewestFirst: true,
    };
    AsyncStorage.setItem(storageKey(data.owner), JSON.stringify(userData)).catch((error) => {
      console.error('Error saving user data:', error);
    });
  }, [data]);

  /** Changes the signed-in account's data. Does nothing while that data is not loaded. */
  const update = useCallback(
    (change: (prev: AccountData) => Partial<AccountData>) => {
      setData((prev) =>
        userId !== null && prev.owner === userId ? { ...prev, ...change(prev) } : prev
      );
    },
    [userId]
  );

  const setSubscribedStores = (change: (prev: string[]) => string[]) =>
    update((d) => ({ subscribedStores: change(d.subscribedStores) }));
  const setFavorites = (change: (prev: Product[]) => Product[]) =>
    update((d) => ({ favorites: change(d.favorites) }));
  const setLists = (change: (prev: List[]) => List[]) =>
    update((d) => ({ lists: change(d.lists) }));
  const setFollowingIds = (change: (prev: Set<string>) => Set<string>) =>
    update((d) => ({ followingIds: change(d.followingIds) }));

  const resetUserData = () => {
    loadSeq.current++;
    if (userId === null) return;
    removeSharedData(userId).catch((error) => {
      console.error('Error removing shared user data:', error);
    });
    // The account stays loaded: the save effect replaces its saved data with the defaults,
    // and later changes are saved too.
    setData({ ...emptyData(), owner: userId });
  };

  const toggleStoreSubscription = (storeName: string) => {
    setSubscribedStores(prev =>
      prev.includes(storeName)
        ? prev.filter(s => s !== storeName)
        : [...prev, storeName]
    );
  };

  const toggleFavorite = (product: Product) => {
    setFavorites(prev => {
      const exists = prev.some(p => p.item_link === product.item_link);
      if (exists) {
        return prev.filter(p => p.item_link !== product.item_link);
      }
      return [product, ...prev];
    });
  };

  const isFavorite = (product: Product) => {
    return favorites.some(p => p.item_link === product.item_link);
  };

  const followUser = (userId: string) => {
    setFollowingIds(prev => new Set(prev).add(userId));
  };

  const unfollowUser = (userId: string) => {
    setFollowingIds(prev => {
      const next = new Set(prev);
      next.delete(userId);
      return next;
    });
  };

  const isFollowing = (userId: string) => followingIds.has(userId);

  const createList = (name: string) => {
    const newList: List = {
      id: Date.now().toString(),
      name,
      products: [],
      createdAt: new Date().toISOString(),
    };
    setLists(prev => [...prev, newList]);
    return newList.id;
  };

  const deleteList = (listId: string) => {
    setLists(prev => prev.filter(list => list.id !== listId));
  };

  const addToList = (listId: string, product: Product) => {
    setLists(prev =>
      prev.map(list => {
        if (list.id === listId) {
          const exists = list.products.some(p => p.item_link === product.item_link);
          if (!exists) {
            return { ...list, products: [...list.products, product] };
          }
        }
        return list;
      })
    );
  };

  const removeFromList = (listId: string, product: Product) => {
    setLists(prev =>
      prev.map(list => {
        if (list.id === listId) {
          return {
            ...list,
            products: list.products.filter(p => p.item_link !== product.item_link),
          };
        }
        return list;
      })
    );
  };

  return (
    <UserContext.Provider
      value={{
        accountDataStatus,
        retryAccountData,
        subscribedStores,
        favorites,
        lists,
        currentUserId,
        toggleStoreSubscription,
        toggleFavorite,
        isFavorite,
        followUser,
        unfollowUser,
        isFollowing,
        createList,
        deleteList,
        addToList,
        removeFromList,
        resetUserData,
      }}
    >
      {children}
    </UserContext.Provider>
  );
};

export const useUser = () => {
  const context = useContext(UserContext);
  if (!context) {
    throw new Error('useUser must be used within UserProvider');
  }
  return context;
};