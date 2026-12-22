import { Product } from '../types';

export type FeedRow =
  /** One large and two small products. `largeSide` is where the large one sits. */
  | { type: 'group'; key: string; largeSide: 'left' | 'right'; large: Product; small: [Product, Product] }
  | { type: 'full'; key: string; product: Product }
  /** Two equal tiles: what is left when a group is one product short. */
  | { type: 'pair'; key: string; products: [Product, Product] };

const GROUP_SIZE = 3;
/** Group, full width, mirrored group, full width. */
const CYCLE = [GROUP_SIZE, 1, GROUP_SIZE, 1] as const;

/**
 * Turns the flat product list into feed rows by position alone, so a longer list starts with the
 * same rows. With `complete` false more products are coming, and an unfinished last group is
 * left out so that no row on screen changes shape when they arrive.
 */
export function buildFeedRows(products: Product[], complete = true): FeedRow[] {
  const rows: FeedRow[] = [];
  let start = 0;
  for (let step = 0; start < products.length; step++) {
    const slot = step % CYCLE.length;
    const size = CYCLE[slot];
    const [first, second, third] = products.slice(start, start + size);
    const key = `${start}-${first.item_link}`;
    if (size === 1) {
      rows.push({ type: 'full', key, product: first });
    } else if (third) {
      rows.push({ type: 'group', key, largeSide: slot === 0 ? 'left' : 'right', large: first, small: [second, third] });
    } else if (!complete && rows.length > 0) {
      break;
    } else if (second) {
      rows.push({ type: 'pair', key, products: [first, second] });
    } else {
      rows.push({ type: 'full', key, product: first });
    }
    start += size;
  }
  return rows;
}
