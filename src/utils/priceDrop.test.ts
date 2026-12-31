import { hasPriceDropped, priceDropsFirst, readCurrentPrice } from './priceDisplay';
import { makeProduct } from '../testUtils';

describe('readCurrentPrice', () => {
  it.each([
    ['$110', 110],
    ['$1,250.50', 1250.5],
    ['$19.95 $15.00', 15],
    ['100 USD', 100],
    ['Was $100, now $70', 70],
    ['Was $100, now $70$100$70', 70],
  ])('reads %s', (text, amount) => {
    expect(readCurrentPrice(text)).toBe(amount);
  });

  it.each([
    '',
    'Sold out',
    'From $10',
    '$100.95 - $118.95',
    '$107.99 — $199.99',
    '$90 $72 - $90',
    '$20 $30',
    'null $112.95',
    'Was $100, now $20 - $30',
    '€40',
    '$1,2',
  ])('reads no price from %j', (text) => {
    expect(readCurrentPrice(text)).toBeNull();
  });
});

const item = (n: number, price: string, saved_price?: string) => ({
  ...makeProduct(n),
  price,
  saved_price,
});

describe('hasPriceDropped', () => {
  it('is true for a lower price only', () => {
    expect(hasPriceDropped(item(1, '$8', '$10'))).toBe(true);
    expect(hasPriceDropped(item(1, '$10.00', '$10'))).toBe(false);
    expect(hasPriceDropped(item(1, '$12', '$10'))).toBe(false);
  });

  it('is false when a price is missing or cannot be read', () => {
    expect(hasPriceDropped(item(1, '$8'))).toBe(false);
    expect(hasPriceDropped(item(1, '$8', '$10 - $20'))).toBe(false);
    expect(hasPriceDropped(item(1, '', '$10'))).toBe(false);
  });

  it('is false for a product that is no longer available', () => {
    expect(hasPriceDropped({ ...item(1, '$8', '$10'), unavailable: true })).toBe(false);
  });
});

it('puts the price drops first and keeps the order of each group', () => {
  const products = [
    item(1, '$10', '$10'),
    item(2, '$5', '$10'),
    item(3, '$12', '$10'),
    item(4, '$7', '$10'),
  ];
  expect(priceDropsFirst(products).map((p) => p.item_name)).toEqual([
    'Item 2',
    'Item 4',
    'Item 1',
    'Item 3',
  ]);
});
