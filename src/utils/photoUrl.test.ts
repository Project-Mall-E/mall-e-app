import { PHOTO_WIDTHS, photoUrl } from './photoUrl';

// One real link from each store.
const ALO = 'https://cdn.shopify.com/s/files/1/2185/2813/files/W54187R_01_b2_s1_a1_dWT26_m288.jpg?v=1795196694';
const BRANDY = 'https://us.brandymelville.com/cdn/shop/files/MU901C4DB00888_533x.jpg?v=1785192346';
const POLLY =
  'https://us.princesspolly.com/cdn/shop/files/1_9bb65354-ebe7-436f-9a93-c724d4e8fb92_373x506_crop_center.jpg?v=1783473644';
const EAGLE = 'https://s7d2.scene7.com/is/image/aeo/2162_2560_073_of?$plp-web-desktop$&fmt=jpeg';
const CARHARTT = 'https://imgcdn.carhartt.com/is/image/Carhartt/B0000598_201?$pdp-primary-image-static$';
const ABERCROMBIE = 'https://img.abercrombie.com/is/image/anf/KIC_159-7517-00466-900_model1?policy=product-medium';

describe('photoUrl', () => {
  it('adds a width to a Shopify link', () => {
    expect(photoUrl(ALO, 328)).toBe(`${ALO}&width=400`);
  });

  it('takes the size out of a Shopify file name', () => {
    expect(photoUrl(BRANDY, 800)).toBe(
      'https://us.brandymelville.com/cdn/shop/files/MU901C4DB00888.jpg?v=1785192346&width=800',
    );
    expect(photoUrl(POLLY, 1079)).toBe(
      'https://us.princesspolly.com/cdn/shop/files/1_9bb65354-ebe7-436f-9a93-c724d4e8fb92.jpg?v=1783473644&width=1080',
    );
  });

  it('asks a Scene7 server for the width alone', () => {
    expect(photoUrl(EAGLE, 1079)).toBe('https://s7d2.scene7.com/is/image/aeo/2162_2560_073_of?wid=1080&fmt=jpeg&dpr=off');
    expect(photoUrl(CARHARTT, 328)).toBe(
      'https://imgcdn.carhartt.com/is/image/Carhartt/B0000598_201?wid=400&hei=400&fmt=jpeg&dpr=off',
    );
  });

  it('picks the larger Abercrombie preset for a large place only', () => {
    expect(photoUrl(ABERCROMBIE, 328)).toBe(ABERCROMBIE);
    expect(photoUrl(ABERCROMBIE, 630)).toBe(ABERCROMBIE.replace('product-medium', 'product-large'));
  });

  it('keeps the link of an unknown server', () => {
    const unknown = 'https://images.example.test/a_533x.jpg?v=2';
    expect(photoUrl(unknown, 800)).toBe(unknown);
  });

  it('replaces a width that the link already has', () => {
    expect(photoUrl(`${ALO}&width=2000&height=3000`, 800)).toBe(`${ALO}&width=800`);
    expect(photoUrl('https://s7d2.scene7.com/is/image/aeo/a?wid=50&hei=60', 800)).toBe(
      'https://s7d2.scene7.com/is/image/aeo/a?wid=800&fmt=jpeg&dpr=off',
    );
  });

  it('asks only for widths from the list', () => {
    const widths = [1, 440, 441, 880, 881, 1188, 1189, 5000].map(
      pixels => Number(/width=(\d+)/.exec(photoUrl(ALO, pixels))?.[1]),
    );
    expect(widths).toEqual([400, 400, 800, 800, 1080, 1080, 1600, 1600]);
    expect(widths.every(width => (PHOTO_WIDTHS as readonly number[]).includes(width))).toBe(true);
  });
});
