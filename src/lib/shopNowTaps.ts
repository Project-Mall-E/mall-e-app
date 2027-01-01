import { anonymousSupabase } from './supabase';
import { reportError } from './errorReporting';

/**
 * Adds one to the "Shop now" count of a product. The caller does not wait for it, and a
 * failure is only reported, so that the count never gets in the way of the store page.
 */
export async function countShopNowTap(itemLink: string): Promise<void> {
  try {
    const { error } = await anonymousSupabase.rpc('count_shop_now_tap', { item_link: itemLink });
    if (error) reportError('Error counting a Shop now tap', error);
  } catch (error) {
    reportError('Error counting a Shop now tap', error);
  }
}
