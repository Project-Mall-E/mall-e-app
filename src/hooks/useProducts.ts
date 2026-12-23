import { useState, useEffect, useRef, useCallback } from 'react';
import { Product } from '../types';
import { appendSpread, fetchStoreBatch, startStores } from '../lib/storeFeed';
import { buildFilterArgs, EMPTY_FILTERS } from '../utils/searchFilters';

/** Most products one load asks for, shared between the stores. Enough to fill the three discovery rows. */
export const DISCOVERY_POOL_SIZE = 150;

const BROWSE_ARGS = buildFilterArgs('', EMPTY_FILTERS);

type Options = {
  /** False sends no request. The first time it is true the products load, and they are kept after that. */
  enabled: boolean;
  /** Store names to mix. `null` while the list is still loading; empty asks all stores together. */
  stores: string[] | null;
};

/** The newest products of every store, for the discovery rows on Search. */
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
    const targets = startStores(storeNames);
    // At least one row per store; the server caps a single request on its own.
    const pageSize = Math.max(1, Math.floor(DISCOVERY_POOL_SIZE / targets.length));
    const batch = await fetchStoreBatch(targets, BROWSE_ARGS, pageSize);
    if (generation !== generationRef.current) return;
    // With no answer at all, the next visit to the rows tries again.
    if (batch.noAnswer) requestedRef.current = false;
    setProducts(appendSpread([], batch.products));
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
