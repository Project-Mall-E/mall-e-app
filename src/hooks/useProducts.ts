import { useState, useEffect, useRef, useCallback } from 'react';
import { Product } from '../types';
import { appendSpread, fetchStoreBatch, firstPage } from '../lib/storeFeed';
import { buildFilterArgs, EMPTY_FILTERS } from '../utils/searchFilters';
import { reportError } from '../lib/errorReporting';

/** Most products one load asks for, shared between the stores. Enough to fill the three discovery rows. */
export const DISCOVERY_POOL_SIZE = 150;

/** Rows from each store when the store list did not load. */
const UNKNOWN_STORES_PAGE_SIZE = 20;

const { q: _q, stores: _stores, ...BROWSE_FILTERS } = buildFilterArgs('', EMPTY_FILTERS);

/** How a load ended. `dropped`: a newer load took its place, or there was nothing to ask yet. */
export type LoadOutcome = 'loaded' | 'failed' | 'dropped';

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
  const [failed, setFailed] = useState(false);
  /** True once a load has started and not failed, so coming back to the rows does not ask again. */
  const requestedRef = useRef(false);
  /** Bumped by every load so an older one still in flight is dropped. */
  const generationRef = useRef(0);

  const load = useCallback(async (storeNames: string[]): Promise<LoadOutcome> => {
    const generation = ++generationRef.current;
    requestedRef.current = true;
    setLoading(true);
    // At least one row per store.
    const pageSize =
      storeNames.length > 0
        ? Math.max(1, Math.floor(DISCOVERY_POOL_SIZE / storeNames.length))
        : UNKNOWN_STORES_PAGE_SIZE;
    let found: Product[] | null = null;
    try {
      found = (await fetchStoreBatch(firstPage(storeNames), BROWSE_FILTERS, pageSize)).products;
    } catch (e) {
      reportError('Error loading discovery products', e);
    }
    if (generation !== generationRef.current) return 'dropped';
    // After a failure the products stay as they were, and the next visit to the rows tries again.
    if (found) setProducts(appendSpread([], found));
    else requestedRef.current = false;
    setFailed(!found);
    setLoading(false);
    return found ? 'loaded' : 'failed';
  }, []);

  useEffect(() => {
    if (!enabled || stores === null || requestedRef.current) return;
    void load(stores);
  }, [enabled, stores, load]);

  const refreshProducts = useCallback(
    async (): Promise<LoadOutcome> => (stores === null ? 'dropped' : load(stores)),
    [stores, load]
  );

  return {
    products,
    loading,
    /** The request of the last load failed. With no products, this is why there are none. */
    failed,
    refreshProducts,
  };
};
