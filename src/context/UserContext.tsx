import React, { createContext, useContext, useState, useEffect, useCallback, useRef, ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Product, List, UserData } from '../types';

interface UserContextType {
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
  createList: (name: string) => void;
  deleteList: (listId: string) => void;
  addToList: (listId: string, product: Product) => void;
  removeFromList: (listId: string, product: Product) => void;
  /** Clears saved stores, favorites and lists (memory and storage), e.g. after account deletion. */
  resetUserData: () => void;
}

const UserContext = createContext<UserContextType | undefined>(undefined);

const STORAGE_KEY = '@mall_e_user_data';

export const UserProvider = ({ children }: { children: ReactNode }) => {
  const [subscribedStores, setSubscribedStores] = useState<string[]>(['AmericanEagle']);
  const [favorites, setFavorites] = useState<Product[]>([]);
  const [lists, setLists] = useState<List[]>([]);
  const [followingIds, setFollowingIds] = useState<Set<string>>(new Set());
  const currentUserId: string | null = null;
  // Set by resetUserData so a storage read that is still pending cannot restore old data.
  const resetRequested = useRef(false);

  useEffect(() => {
    loadUserData();
  }, []);

  const loadUserData = async () => {
    try {
      const data = await AsyncStorage.getItem(STORAGE_KEY);
      if (data && !resetRequested.current) {
        const userData: UserData = JSON.parse(data);
        setSubscribedStores(userData.subscribedStores || ['AmericanEagle']);

        let favorites = userData.favorites || [];
        const needsFavoritesOrderMigration = !userData.favoritesNewestFirst;
        if (needsFavoritesOrderMigration) {
          favorites = [...favorites].reverse();
        }
        setFavorites(favorites);
        setLists(userData.lists || []);

        if (needsFavoritesOrderMigration) {
          const migrated: UserData = {
            ...userData,
            subscribedStores: userData.subscribedStores || ['AmericanEagle'],
            favorites,
            lists: userData.lists || [],
            favoritesNewestFirst: true,
          };
          if (!resetRequested.current) {
            await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(migrated));
          }
        }
      }
    } catch (error) {
      console.error('Error loading user data:', error);
    }
  };

  const saveUserData = useCallback(async () => {
    try {
      const userData: UserData = {
        subscribedStores,
        favorites,
        lists,
        favoritesNewestFirst: true,
      };
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(userData));
    } catch (error) {
      console.error('Error saving user data:', error);
    }
  }, [subscribedStores, favorites, lists]);

  useEffect(() => {
    saveUserData();
  }, [saveUserData]);

  const resetUserData = () => {
    resetRequested.current = true;
    AsyncStorage.removeItem(STORAGE_KEY).catch(() => {});
    setSubscribedStores(['AmericanEagle']);
    setFavorites([]);
    setLists([]);
    setFollowingIds(new Set());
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