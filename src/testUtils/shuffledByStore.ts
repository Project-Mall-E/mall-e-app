/** A stand-in for the `shuffled_products_by_store` database function. */

export type FeedArgs = {
  stores: string[] | null;
  page_size: number;
  cursors: Record<string, { id: number; floor: number }> | null;
  seed: number;
  recent_pool: number | null;
};

/** A store's order for a seed: the ids from a start point that the seed gives, wrapping around. */
export function seededOrder(ids: number[], seed: number): number[] {
  const start = ids.length > 0 ? seed % ids.length : 0;
  return [...ids.slice(start), ...ids.slice(0, start)];
}

/** `catalog` holds each store's product ids, newest first. */
export function shuffledByStore(catalog: Record<string, number[]>, { stores, page_size, cursors, seed, recent_pool }: FeedArgs) {
  const data = (stores ?? Object.keys(catalog)).flatMap(store => {
    const ids = catalog[store] ?? [];
    const floor = recent_pool ? (cursors?.[store]?.floor ?? ids[recent_pool - 1] ?? 0) : 0;
    const order = [...seededOrder(ids.filter(id => id >= floor), seed), ...seededOrder(ids.filter(id => id < floor), seed)];
    const last = cursors?.[store]?.id;
    return order
      .slice(last === undefined ? 0 : order.indexOf(last) + 1)
      .slice(0, page_size)
      .map(id => ({
        id,
        rank: 0,
        pool_floor: floor,
        store,
        item_name: `${store} ${id}`,
        item_image_link: `https://img/${id}.jpg`,
        item_link: `https://shop/${id}`,
        price: id,
        tags: [],
      }));
  });
  return Promise.resolve({ data, error: null });
}
