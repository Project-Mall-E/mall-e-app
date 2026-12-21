import { formatAmount, getPriceDisplay, isWasNowText } from './priceDisplay';
import { normalizeProduct, ProductRow } from './normalizeProduct';

const row = (over: Partial<ProductRow>): ProductRow => ({
  store: 'Zara',
  item_name: 'Shirt',
  item_image_link: 'https://example.test/a.png',
  item_image_links: null,
  item_link: 'https://example.test/a',
  price_text: '$45',
  price: 45,
  ...over,
});

const shown = (over: Partial<ProductRow>) => getPriceDisplay(normalizeProduct(row(over))!);

describe('price of a product row', () => {
  it('shows both prices for a sale item, built from the numbers', () => {
    expect(shown({ price_text: 'Was $100, now $70$100$70', price: 70, original_price: 100, on_sale: true }))
      .toEqual({ current: '$70', original: '$100', onSale: true });
  });

  it('works out the sale when the row has no on_sale column', () => {
    expect(shown({ price_text: '$29.5', price: '29.50', original_price: '59.95' }))
      .toEqual({ current: '$29.50', original: '$59.95', onSale: true });
  });

  it('keeps the price text of a plain item', () => {
    expect(shown({ price_text: '38 USD', price: 38, on_sale: false }))
      .toEqual({ current: '38 USD', original: undefined, onSale: false });
  });

  it('shows no icon when the original price is not above the price', () => {
    expect(shown({ price: 45, original_price: 45 })).toEqual({ current: '$45', original: undefined, onSale: false });
  });

  it('shows the icon without a crossed-out price when the original price is missing', () => {
    expect(shown({ price_text: '$60', price: 60, original_price: null, on_sale: true }))
      .toEqual({ current: '$60', original: undefined, onSale: true });
  });

  it('builds the price from the number when the text says Now on a plain item', () => {
    expect(shown({ price_text: 'Now:$9.49', price: 9.49 })).toMatchObject({ current: '$9.49', onSale: false });
  });

  it('reads the amounts from the text when a row has no price number', () => {
    expect(shown({ price_text: 'Was $100, now $70', price: null }))
      .toEqual({ current: '$70', original: '$100', onSale: true });
  });
});

describe('price of a product saved by an earlier version', () => {
  it('reads both amounts out of the sentence', () => {
    expect(getPriceDisplay({ price: 'Was $1,100, now $70$1,100$70' }))
      .toEqual({ current: '$70', original: '$1,100', onSale: true });
  });

  it('reads a lone Now price', () => {
    expect(getPriceDisplay({ price: 'Now:$9.49' })).toEqual({ current: '$9.49', original: undefined, onSale: false });
  });

  it('never returns the sentence', () => {
    expect(getPriceDisplay({ price: 'Was and now' }).current).toBe('');
  });
});

describe('helpers', () => {
  it('formats cents only when there are some', () => {
    expect([formatAmount(70), formatAmount('70.00'), formatAmount(9.5)]).toEqual(['$70', '$70', '$9.50']);
  });

  it('matches Was and Now as words only', () => {
    expect(['Was$100', 'now $5', 'Snowboard $5', 'Washed $9'].map(isWasNowText)).toEqual([true, true, false, false]);
  });
});
