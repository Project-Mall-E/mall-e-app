import { Product, ProductSize } from '../types';
import type { RpcRow } from '../types/db';
import { formatAmount, isRangeOrFromText } from './priceDisplay';

export type ProductTagRow = { id: number; name: string };

type SearchRow = RpcRow<'search_catalog'>;
type FeedRow = RpcRow<'shuffled_products_by_store'>;

/** The columns both product functions return. A column that one of them loses is no longer here. */
type Columns = Pick<SearchRow, keyof SearchRow & keyof FeedRow> & Pick<FeedRow, 'pool_floor'>;

/** Every row has these. The others are only read when they are there. */
type Always = 'store' | 'item_name' | 'item_image_link' | 'item_image_links' | 'item_link' | 'price_text' | 'price';

/** A value may be missing, and a number may arrive as text. `tags` is JSON, so it is checked when read. */
type Loose<K extends keyof Columns> =
  K extends 'tags' ? unknown : Columns[K] extends number ? number | string | null : Columns[K] | null;

/**
 * `rank`, `id`, `pool_floor` and `match_level` are for the next page; a Product does not hold the first
 * three. `match_level` 0 is known to match, 1 has no size or gender information.
 */
export type ProductRow = { [K in Always]: Loose<K> } & { [K in Exclude<keyof Columns, Always>]?: Loose<K> };

function parseTags(raw: ProductRow['tags']): ProductTagRow[] {
  if (raw == null) return [];
  if (!Array.isArray(raw)) return [];
  const out: ProductTagRow[] = [];
  for (const el of raw) {
    if (el && typeof el === 'object' && 'name' in el) {
      const name = String((el as { name?: unknown }).name ?? '').trim();
      if (name) {
        const id = Number((el as { id?: unknown }).id);
        out.push({ id: Number.isFinite(id) ? id : 0, name });
      }
    }
  }
  return out;
}

export function normalizeProduct(row: ProductRow): Product | null {
  const itemLink = row.item_link?.trim() ?? '';
  if (!itemLink) return null;

  const imageLinks = (row.item_image_links ?? [])
    .map(link => link?.trim())
    .filter((link): link is string => Boolean(link));
  const primaryImage = row.item_image_link?.trim() || imageLinks[0] || '';
  const allImages = imageLinks.length > 0 ? imageLinks : [primaryImage].filter(Boolean);

  const tagRows = parseTags(row.tags);
  const tags = tagRows.map(t => t.name.trim()).filter(Boolean);

  const descriptions = (row.item_descriptions ?? [])
    .map(d => d?.trim())
    .filter((d): d is string => Boolean(d));

  const onSale =
    row.on_sale ??
    (row.original_price != null && row.price != null && Number(row.original_price) > Number(row.price));
  const priceText = row.price_text?.trim() ?? '';
  // The price is written from the number, so that all stores look the same. A range or
  // "From" text says more than the number, so it is kept, except on a sale. With no
  // number, the text is kept and `getPriceDisplay` reads the amounts out of it.
  const useText = priceText !== '' && (row.price == null || (!onSale && isRangeOrFromText(priceText)));

  return {
    store: row.store?.trim() ?? '',
    item_name: row.item_name?.trim() ?? '',
    item_image_link: primaryImage,
    item_image_links: allImages,
    item_link: itemLink,
    price: useText ? priceText : row.price != null ? formatAmount(row.price) : '',
    tags,
    ...(descriptions.length > 0 ? { item_descriptions: descriptions } : {}),
    ...(row.original_price != null ? { original_price: formatAmount(row.original_price) } : {}),
    ...(onSale ? { on_sale: true } : {}),
    ...(row.color_name?.trim() ? { color_name: row.color_name.trim() } : {}),
    ...(row.style_group_id?.trim() ? { style_group_id: row.style_group_id.trim() } : {}),
    ...(Number(row.match_level) > 0 ? { match_level: Number(row.match_level) } : {}),
  };
}

const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value.trim() : null);

/** Reads the `sizes` column. An entry without a label is left out. */
export function normalizeSizes(raw: unknown): ProductSize[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((entry: unknown) => {
    const size = (entry ?? {}) as Record<string, unknown>;
    const label = text(size.label);
    if (!label) return [];
    return [{
      label,
      system: text(size.system),
      value: text(size.value),
      in_stock: typeof size.in_stock === 'boolean' ? size.in_stock : null,
    }];
  });
}
