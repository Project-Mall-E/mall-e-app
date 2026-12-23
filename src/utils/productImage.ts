import { Product } from '../types';

/** Shown for a product with no photo. It ships with the app, so it needs no outside site. */
export const NO_PHOTO: number = require('../../assets/no-photo.png');

// Favorites and lists saved by older versions hold this site's address as their photo.
const OLD_PLACEHOLDER = /^https?:\/\/via\.placeholder\.com\//i;

const isPhoto = (link: string | null | undefined): link is string =>
  Boolean(link) && !OLD_PLACEHOLDER.test(link as string);

/** The `source` of an image for one photo link, which may be empty. */
export const productImageSource = (link: string | null | undefined) =>
  isPhoto(link) ? { uri: link } : NO_PHOTO;

/** Every photo of a product, for a swipeable list. With none, one empty link. */
export function productPhotos(product: Product): string[] {
  const links = (product.item_image_links ?? []).filter(isPhoto);
  if (links.length > 0) return links;
  return [isPhoto(product.item_image_link) ? product.item_image_link : ''];
}
