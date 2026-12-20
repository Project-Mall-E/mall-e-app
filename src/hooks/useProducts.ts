import { useState, useEffect, useRef, useCallback } from 'react';
import { Product } from '../types';
import { supabase } from '../lib/supabase';
import { normalizeProduct, ProductRow } from '../utils/normalizeProduct';

/** Fisher–Yates shuffle — mixes store order instead of DB insertion/created order */
function shuffleProducts<T>(items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Rows per request. Below the 1,000-row cap that the Supabase free plan puts on every request. */
export const FEED_PAGE_SIZE = 500;

export const useProducts = () => {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const nextOffsetRef = useRef(0);
  const busyRef = useRef(false);
  /** Bumped by a refresh so a page that was still in flight is dropped. */
  const generationRef = useRef(0);

  const fetchPage = useCallback(async (offset: number) => {
    const { data, error } = await supabase
      .from('products_with_tags')
      .select(
        'store,item_name,item_image_link,item_image_links,item_link,price_text,price,item_descriptions,tags'
      )
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(offset, offset + FEED_PAGE_SIZE - 1);
    if (error) throw error;
    const rows = (data as ProductRow[] | null) ?? [];
    const page = rows.map(normalizeProduct).filter((product): product is Product => product !== null);
    return { page, fetched: rows.length };
  }, []);

  const loadProducts = useCallback(
    async (isRefresh = false) => {
      const generation = ++generationRef.current;
      busyRef.current = true;
      setLoadingMore(false);
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      try {
        const { page, fetched } = await fetchPage(0);
        if (generation !== generationRef.current) return;
        nextOffsetRef.current = fetched;
        setHasMore(fetched === FEED_PAGE_SIZE);
        setProducts(shuffleProducts(page));
      } catch (error) {
        if (generation !== generationRef.current) return;
        console.error('Error loading products:', error);
        nextOffsetRef.current = 0;
        setHasMore(false);
        setProducts([]);
      } finally {
        if (generation === generationRef.current) {
          busyRef.current = false;
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [fetchPage]
  );

  /** Appends the next page. The shuffle applies to the new page only, so rows already on screen do not move. */
  const loadMore = useCallback(async () => {
    if (busyRef.current || !hasMore) return;
    const generation = generationRef.current;
    busyRef.current = true;
    setLoadingMore(true);
    try {
      const { page, fetched } = await fetchPage(nextOffsetRef.current);
      if (generation !== generationRef.current) return;
      nextOffsetRef.current += fetched;
      setHasMore(fetched === FEED_PAGE_SIZE);
      setProducts(prev => {
        const seen = new Set(prev.map(p => p.item_link));
        return [...prev, ...shuffleProducts(page.filter(p => !seen.has(p.item_link)))];
      });
    } catch (error) {
      if (generation !== generationRef.current) return;
      console.error('Error loading more products:', error);
      setHasMore(false);
    } finally {
      if (generation === generationRef.current) {
        busyRef.current = false;
        setLoadingMore(false);
      }
    }
  }, [fetchPage, hasMore]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const refreshProducts = async () => {
    await loadProducts(true);
  };

  const getProductsByStore = (storeNames: string[]) => {
    return products.filter(p => storeNames.includes(p.store));
  };

  const getProductsNotInStores = (storeNames: string[]) => {
    return products.filter(p => !storeNames.includes(p.store));
  };

  const getAllStores = () => {
    return Array.from(new Set(products.map(p => p.store)));
  };

  const searchProducts = (query: string) => {
    const lowerQuery = query.toLowerCase();
    return products.filter(p => {
      const descBlob = (p.item_descriptions ?? []).join(' ').toLowerCase();
      return (
        p.item_name.toLowerCase().includes(lowerQuery) ||
        p.store.toLowerCase().includes(lowerQuery) ||
        descBlob.includes(lowerQuery) ||
        p.tags.some(tag => tag.toLowerCase().includes(lowerQuery))
      );
    });
  };

  return {
    products,
    loading,
    refreshing,
    loadingMore,
    hasMore,
    loadMore,
    refreshProducts,
    getProductsByStore,
    getProductsNotInStores,
    getAllStores,
    searchProducts,
  };
};
