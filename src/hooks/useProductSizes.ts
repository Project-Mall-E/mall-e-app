import { useCallback, useEffect, useState } from 'react';
import { reportError } from '../lib/errorReporting';
import { supabase } from '../lib/supabase';
import { ProductSize } from '../types';
import { normalizeSizes } from '../utils/normalizeProduct';

export type ProductSizes = {
  loading: boolean;
  /** The read did not work, which is not the same as a product with no size data. */
  failed: boolean;
  sizes: ProductSize[];
  ranges: string[];
  retry: () => void;
};

const NOTHING = { failed: false, sizes: [] as ProductSize[], ranges: [] as string[] };

/** The sizes of one product, read when its page opens: the feeds do not return them. */
export function useProductSizes(itemLink: string): ProductSizes {
  const [attempt, setAttempt] = useState(0);
  const [read, setRead] = useState({ link: '', attempt: 0, ...NOTHING });

  useEffect(() => {
    let active = true;
    const load = async () => {
      let found = NOTHING;
      try {
        const { data, error } = await supabase
          .from('products')
          .select('sizes, size_ranges')
          .eq('item_link', itemLink)
          .maybeSingle();
        if (error) {
          reportError('Could not read the sizes', error);
          found = { ...NOTHING, failed: true };
        } else if (data) {
          found = {
            failed: false,
            sizes: normalizeSizes(data.sizes),
            ranges: Array.isArray(data.size_ranges) ? data.size_ranges : [],
          };
        }
      } catch (error) {
        if (!(error instanceof Error)) throw error;
        reportError('Could not read the sizes', error);
        found = { ...NOTHING, failed: true };
      }
      if (active) setRead({ link: itemLink, attempt, ...found });
    };
    load();
    return () => {
      active = false;
    };
  }, [itemLink, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  // Another product's sizes are never shown while this one's are read.
  return read.link === itemLink && read.attempt === attempt
    ? { loading: false, failed: read.failed, sizes: read.sizes, ranges: read.ranges, retry }
    : { loading: true, ...NOTHING, retry };
}
