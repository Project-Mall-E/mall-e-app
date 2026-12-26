import { useState, useEffect, useRef, useCallback } from 'react';
import { Product } from '../types';
import { appendSpread, fetchStoreBatch, firstPage } from '../lib/storeFeed';
import { buildFilterArgs, EMPTY_FILTERS } from '../utils/searchFilters';

/** Most products one load asks for, shared between the stores. Enough to fill the three discovery rows. */
export const DISCOVERY_POOL_SIZE = 150;

/** Rows from each store when the store list did not load. */
const UNKNOWN_STORES_PAGE_SIZE = 20;

const { q: _q, stores: _stores, ...BROWSE_FILTERS } = buildFilterArgs('', EMPTY_FILTERS);

type Options = {
  /** False sends no request. The first time it is true the products load, and they are kept after that. */
  enabled: boolean;
  /** Store names to mix. `null` while the list is still loading; empty asks for every store. */
  stores: string[] | null;
};

/** Products of every store, different on each load, for the discovery rows on Search. */
export const useProducts = ({ enabled, stores }: Options) => {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  /** True once a load has started and not failed, so coming back to the rows does not ask again. */
  const requestedRef = useRef(false);
  /** Bumped by every load so an older one still in flight is dropped. */
  const generationRef = useRef(0);

  const load = useCallback(async (storeNames: string[]) => {
    const generation = ++generationRef.current;
    requestedRef.current = true;
    // At least one row per store.
    const pageSize =
      storeNames.length > 0
        ? Math.max(1, Math.floor(DISCOVERY_POOL_SIZE / storeNames.length))
        : UNKNOWN_STORES_PAGE_SIZE;
    let found: Product[] = [];
    let failed = false;
    try {
      found = (await fetchStoreBatch(firstPage(storeNames), BROWSE_FILTERS, pageSize)).products;
    } catch (e) {
      failed = true;
      console.error('Error loading discovery products:', e);
    }
    if (generation !== generationRef.current) return;
    // After a failure, the next visit to the rows tries again.
    if (failed) requestedRef.current = false;
    setProducts(appendSpread([], found));
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!enabled || stores === null || requestedRef.current) return;
    setLoading(true);
    void load(stores);
  }, [enabled, stores, load]);

  const refreshProducts = useCallback(async () => {
    if (stores !== null) await load(stores);
  }, [stores, load]);

  return { products, loading, refreshProducts };
};
