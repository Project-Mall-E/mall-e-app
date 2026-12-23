/** Every width the app asks for. The list is short so that screens share cached photos. */
export const PHOTO_WIDTHS = [400, 800, 1080, 1600] as const;

/** A photo this much narrower than its place still looks sharp. */
const UPSCALE_ALLOWED = 1.1;

const photoWidth = (pixels: number) =>
  PHOTO_WIDTHS.find(width => width * UPSCALE_ALLOWED >= pixels) ?? PHOTO_WIDTHS[PHOTO_WIDTHS.length - 1];

const SHOPIFY = /^https:\/\/(cdn\.shopify\.com\/|(us\.brandymelville|us\.princesspolly)\.com\/cdn\/shop\/)/i;
const SCENE7 = /^https:\/\/(s7d2\.scene7\.com|imgcdn\.carhartt\.com)\/is\/image\//i;
const CARHARTT = /^https:\/\/imgcdn\.carhartt\.com\//i;
const ABERCROMBIE = /^https:\/\/img\.abercrombie\.com\/is\/image\//i;

/** A size that Shopify keeps in the file name, such as `_533x` or `_373x506_crop_center`. */
const SHOPIFY_NAME_SIZE = /_(\d+x\d*|x\d+)(_crop_[a-z]+)?(?=\.[a-z]+$)/i;

/**
 * The link to a copy of a photo about `pixels` wide. A link from an image server that
 * the app does not know comes back as it is. Load the saved link if this one fails.
 */
export function photoUrl(link: string, pixels: number): string {
  const width = photoWidth(pixels);
  const [path, ...rest] = link.split('?');
  const query = rest.join('?');

  if (SHOPIFY.test(link)) {
    const kept = query.split('&').filter(part => part && !/^(width|height|crop)=/i.test(part));
    return `${path.replace(SHOPIFY_NAME_SIZE, '')}?${[...kept, `width=${width}`].join('&')}`;
  }
  // The named preset in a saved link overrides the width or bends the photo's shape,
  // so it is dropped. American Eagle's server keeps the shape with the width alone, and
  // multiplies it by the screen density of a phone unless `dpr` is off. Carhartt's photos
  // are square: an equal height keeps them so, also the small "not available" picture.
  if (SCENE7.test(link)) {
    const height = CARHARTT.test(link) ? `&hei=${width}` : '';
    return `${path}?wid=${width}${height}&fmt=jpeg&dpr=off`;
  }
  // Abercrombie ignores a width beside its preset. Its saved preset is 600 wide, which
  // covers a small place; the larger preset is 800 wide.
  if (ABERCROMBIE.test(link) && width > PHOTO_WIDTHS[0]) {
    return link.replace('policy=product-medium', 'policy=product-large');
  }
  return link;
}
