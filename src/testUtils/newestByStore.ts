/** A stand-in for the `newest_products_by_store` database function. */

export type FeedArgs = {
  stores: string[] | null;
  page_size: number;
  cursors: Record<string, number> | null;
};

/** `catalog` holds each store's product ids, newest first. */
export function newestByStore(catalog: Record<string, number[]>, { stores, page_size, cursors }: FeedArgs) {
  const data = (stores ?? Object.keys(catalog)).flatMap(store =>
    (catalog[store] ?? [])
      .filter(id => id < (cursors?.[store] ?? Infinity))
      .slice(0, page_size)
      .map(id => ({
        id,
        rank: 0,
        store,
        item_name: `${store} ${id}`,
        item_image_link: `https://img/${id}.jpg`,
        item_link: `https://shop/${id}`,
        price: id,
        tags: [],
      }))
  );
  return Promise.resolve({ data, error: null });
}
