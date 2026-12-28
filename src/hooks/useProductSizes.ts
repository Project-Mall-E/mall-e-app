import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { ProductSize } from '../types';
import { normalizeSizes } from '../utils/normalizeProduct';

export type ProductSizes = { loading: boolean; sizes: ProductSize[]; ranges: string[] };

const NOTHING = { sizes: [] as ProductSize[], ranges: [] as string[] };

/**
 * The sizes of one product, read when its page opens: the feeds do not return them. A failed read
 * gives the same empty answer as a product with no size data.
 */
export function useProductSizes(itemLink: string): ProductSizes {
  const [read, setRead] = useState({ link: '', ...NOTHING });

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
        if (error) console.warn('Could not read the sizes:', error.message);
        else if (data) {
          found = {
            sizes: normalizeSizes(data.sizes),
            ranges: Array.isArray(data.size_ranges) ? data.size_ranges : [],
          };
        }
      } catch (error) {
        if (!(error instanceof Error)) throw error;
        console.warn('Could not read the sizes:', error.message);
      }
      if (active) setRead({ link: itemLink, ...found });
    };
    load();
    return () => {
      active = false;
    };
  }, [itemLink]);

  // Another product's sizes are never shown while this one's are read.
  return read.link === itemLink
    ? { loading: false, sizes: read.sizes, ranges: read.ranges }
    : { loading: true, ...NOTHING };
}
