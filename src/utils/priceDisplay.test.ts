import { formatAmount, getPriceDisplay, hasPriceDropped, isWasNowText } from './priceDisplay';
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

  it.each([
    ['100 USD', 100, '$100'],
    ['$95', 95, '$95'],
    ['$20.00', 20, '$20'],
    ['$1,200.00', 1200, '$1,200'],
    ['$68 $68.97', '68.00', '$68'],
    ['null $139.95', 139.95, '$139.95'],
    ['$66.5', 66.5, '$66.50'],
  ])('writes the plain price %s from its number', (price_text, price, current) => {
    expect(shown({ price_text, price, on_sale: false })).toEqual({ current, original: undefined, onSale: false });
  });

  it.each(['$33.95 - $65.00', '$59.99 — $64.99', '$12 – $18', 'From $10'])('keeps the store text %s', (price_text) => {
    expect(shown({ price_text, price: 10 }).current).toBe(price_text);
  });

  it('keeps the comma of both prices of a sale', () => {
    expect(shown({ price_text: '$1,500 $1,200', price: 1200, original_price: 1500, on_sale: true }))
      .toEqual({ current: '$1,200', original: '$1,500', onSale: true });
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

describe('saved price text from an earlier version', () => {
  it.each([
    ['78 USD', '$78'],
    ['$20.00', '$20'],
    ['$1200.50', '$1,200.50'],
    ['From $170.00', 'From $170.00'],
    ['$59.99 — $64.99', '$59.99 — $64.99'],
    ['$68 $68.97', '$68 $68.97'],
  ])('shows %s as %s', (price, current) => {
    expect(getPriceDisplay({ price }).current).toBe(current);
  });

  it('formats the original price of a saved sale', () => {
    expect(getPriceDisplay({ price: '$900.00', original_price: '$1200', on_sale: true }))
      .toEqual({ current: '$900', original: '$1,200', onSale: true });
  });

  it('marks a drop from a price saved as "100 USD"', () => {
    expect(hasPriceDropped({ saved_price: '100 USD', price: '$80' })).toBe(true);
    expect(hasPriceDropped({ saved_price: '70 USD', price: '$80' })).toBe(false);
  });

  it('marks a drop between prices with a comma', () => {
    expect(hasPriceDropped({ saved_price: '$1,500', price: '$1,200' })).toBe(true);
  });
});

describe('helpers', () => {
  it('puts a comma in amounts of 1,000 or more', () => {
    expect([formatAmount(999), formatAmount(1000), formatAmount('1234567.5')])
      .toEqual(['$999', '$1,000', '$1,234,567.50']);
  });

  it('formats cents only when there are some', () => {
    expect([formatAmount(70), formatAmount('70.00'), formatAmount(9.5)]).toEqual(['$70', '$70', '$9.50']);
  });

  it('matches Was and Now as words only', () => {
    expect(['Was$100', 'now $5', 'Snowboard $5', 'Washed $9'].map(isWasNowText)).toEqual([true, true, false, false]);
  });
});
