import { NO_PHOTO, productImageSource, productPhotos } from './productImage';
import { normalizeProduct, ProductRow } from './normalizeProduct';
import { makeProduct } from '../testUtils';

const OLD = 'https://via.placeholder.com/800x800?text=No+Image';

describe('product photos', () => {
  it('uses the bundled image for no photo, also one saved with the old outside address', () => {
    expect(productImageSource('')).toBe(NO_PHOTO);
    expect(productImageSource(undefined)).toBe(NO_PHOTO);
    expect(productImageSource(OLD)).toBe(NO_PHOTO);
    expect(productImageSource('https://store.test/a.jpg')).toEqual({ uri: 'https://store.test/a.jpg' });
  });

  it('lists the real photos only', () => {
    const saved = { ...makeProduct(1), item_image_link: OLD, item_image_links: [OLD] };
    expect(productPhotos(saved)).toEqual(['']);
    expect(productPhotos({ ...saved, item_image_links: [OLD, 'https://store.test/b.jpg'] }))
      .toEqual(['https://store.test/b.jpg']);
    expect(productPhotos(makeProduct(2))).toEqual(['https://example.test/2.png']);
  });

  it('leaves a catalog row with no photo empty', () => {
    const row: ProductRow = {
      store: 'Store', item_name: 'Item', item_link: 'https://store.test/p', price: 1, price_text: null,
      item_image_link: null, item_image_links: null,
    };
    expect(normalizeProduct(row)).toMatchObject({ item_image_link: '', item_image_links: [] });
  });
});
