import { Product } from '../types';

/** Some stores' price text is a sentence such as "Was $100, now $70$100$70". */
const WAS_NOW = /(^|[^a-z])(was|now)($|[^a-z])/i;

export const isWasNowText = (text: string): boolean => WAS_NOW.test(text);

/** A text such as "$33.95 - $65.00" or "From $10", which one amount cannot stand for. */
const RANGE_OR_FROM = /^from\b|\d\s*(?:-|–|—|\bto\b)\s*\$?\s*\d/i;

export const isRangeOrFromText = (text: string): boolean => RANGE_OR_FROM.test(text);

export const formatAmount = (value: number | string): string => {
  const amount = Number(value);
  const [whole, cents] = (Number.isInteger(amount) ? String(amount) : amount.toFixed(2)).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+$)/g, ',');
  return cents === undefined ? `$${grouped}` : `$${grouped}.${cents}`;
};

function amountAfter(text: string, word: 'was' | 'now'): string | undefined {
  const match = text.match(new RegExp(`${word}[^$0-9]*\\$\\s*([0-9]+(,[0-9]{3})*(\\.[0-9]+)?)`, 'i'));
  return match ? `$${match[1]}` : undefined;
}

const toNumber = (text: string) => Number(text.replace(/[^0-9.]/g, ''));

export type PriceDisplay = {
  current: string;
  original?: string;
  onSale: boolean;
};

/**
 * What to show for a product's price. Favorites and lists saved by an earlier
 * version can hold the "Was ... now ..." sentence and no numbers, so the amounts
 * are read out of the sentence for those.
 */
export function getPriceDisplay(product: Pick<Product, 'price' | 'original_price' | 'on_sale'>): PriceDisplay {
  const { current, original, onSale } = readPrices(product);
  return { current: inOneFormat(current), original: original && inOneFormat(original), onSale };
}

function readPrices(product: Pick<Product, 'price' | 'original_price' | 'on_sale'>): PriceDisplay {
  if (!isWasNowText(product.price)) {
    return {
      current: product.price,
      original: product.on_sale ? product.original_price : undefined,
      onSale: product.on_sale === true,
    };
  }
  const current = amountAfter(product.price, 'now') ?? '';
  const original = product.original_price ?? amountAfter(product.price, 'was');
  const onSale = product.on_sale === true || (!!original && !!current && toNumber(original) > toNumber(current));
  return { current, original: onSale ? original : undefined, onSale };
}

const AMOUNT = String.raw`\$(\d{1,3}(?:,\d{3})+|\d+)(\.\d{1,2})?`;
/** "$110", or "$19.95 $15.00": the original price, then the current one. */
const DOLLARS = new RegExp(`^${AMOUNT}(?:\\s+${AMOUNT})?$`);
/** "100 USD". */
const USD = /^(\d{1,3}(?:,\d{3})+|\d+)(\.\d{1,2})? USD$/;
/** "Was $100, now $70", which some stores follow with the two amounts again. */
const WAS_THEN_NOW = new RegExp(
  `^was\\s*${AMOUNT}\\s*,?\\s*now\\s*${AMOUNT}(?:\\s*${AMOUNT}\\s*${AMOUNT})?$`,
  'i'
);

const amountOf = (whole: string, cents = '') => Number(whole.replace(/,/g, '') + cents);

const ONE_DOLLARS = new RegExp(`^${AMOUNT}$`);

/**
 * Items saved by an earlier version hold the store's text, such as "100 USD". A text
 * that is one amount is written like every other price. Any other text is kept.
 */
function inOneFormat(text: string): string {
  const one = text.trim().match(USD) ?? text.trim().match(ONE_DOLLARS);
  return one ? formatAmount(amountOf(one[1], one[2])) : text;
}

/**
 * The current price in a price text, or null when the form is not clear (a range,
 * "From $10", another currency), so that no price drop is claimed from a guess.
 */
export function readCurrentPrice(text: string): number | null {
  const value = text.trim();
  const usd = value.match(USD);
  if (usd) return amountOf(usd[1], usd[2]);
  const wasNow = value.match(WAS_THEN_NOW);
  if (wasNow) return amountOf(wasNow[3], wasNow[4]);
  const dollars = value.match(DOLLARS);
  if (!dollars) return null;
  const first = amountOf(dollars[1], dollars[2]);
  if (dollars[3] === undefined) return first;
  const second = amountOf(dollars[3], dollars[4]);
  return second <= first ? second : null;
}

/** True when an available saved item now costs less than when it was saved. */
export function hasPriceDropped(
  product: Pick<Product, 'price' | 'saved_price' | 'unavailable'>
): boolean {
  if (product.unavailable || product.saved_price === undefined) return false;
  const saved = readCurrentPrice(product.saved_price);
  const current = readCurrentPrice(product.price);
  return saved !== null && current !== null && current < saved;
}

/** The items with a price drop first. Each of the two groups keeps its order. */
export function priceDropsFirst(products: Product[]): Product[] {
  const dropped = products.filter(hasPriceDropped);
  if (dropped.length === 0) return products;
  return [...dropped, ...products.filter((p) => !hasPriceDropped(p))];
}
