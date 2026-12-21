import { Product } from '../types';

/** Some stores' price text is a sentence such as "Was $100, now $70$100$70". */
const WAS_NOW = /(^|[^a-z])(was|now)($|[^a-z])/i;

export const isWasNowText = (text: string): boolean => WAS_NOW.test(text);

export const formatAmount = (value: number | string): string => {
  const amount = Number(value);
  return Number.isInteger(amount) ? `$${amount}` : `$${amount.toFixed(2)}`;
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
