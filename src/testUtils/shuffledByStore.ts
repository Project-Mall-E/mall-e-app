/** A stand-in for the `shuffled_products_by_store` database function. It ignores the seed. */

export type FeedArgs = {
  stores: string[] | null;
  page_size: number;
  cursors: Record<string, { id: number; floor: number }> | null;
  seed: number;
  recent_pool: number | null;
};

/** `catalog` holds each store's product ids, newest first. */
export function shuffledByStore(catalog: Record<string, number[]>, { stores, page_size, cursors, recent_pool }: FeedArgs) {
  const data = (stores ?? Object.keys(catalog)).flatMap(store => {
    const ids = catalog[store] ?? [];
    const floor = recent_pool ? (cursors?.[store]?.floor ?? ids[recent_pool - 1] ?? 0) : 0;
    return ids
      .filter(id => id < (cursors?.[store]?.id ?? Infinity))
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
