// The price line under a product everywhere: the price, then the old price crossed out.
import React, { memo } from 'react';
import { View, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import { Text } from './AppText';
import { Product } from '../types';
import { getPriceDisplay } from '../utils/priceDisplay';

/** Shown for a sale product that has no original price to cross out. */
export const SALE_TEXT = 'Sale';

interface ProductPriceProps {
  product: Product;
  /** `large` is the bigger of the two text sizes of the Home grid. */
  size?: 'large' | 'small';
  color: string;
  /** Color of the crossed-out original price, or of the word "Sale". */
  secondaryColor: string;
  style?: StyleProp<ViewStyle>;
  /** False inside a button that already reads the price out. */
  announce?: boolean;
}

const ProductPrice = memo(function ProductPrice({
  product,
  size = 'large',
  color,
  secondaryColor,
  style,
  announce = true,
}: ProductPriceProps) {
  const { current, original, onSale } = getPriceDisplay(product);
  const saleOnly = onSale && !original;
  const label = [`Price ${current}`, original ? `original price ${original}` : null, saleOnly ? 'on sale' : null]
    .filter(Boolean)
    .join(', ');
  const line = size === 'large' ? styles.largeLine : styles.smallLine;

  return (
    // A long original price wraps to a second line; the current price is never cut.
    <View
      style={[styles.prices, style]}
      accessible={announce}
      accessibilityLabel={announce ? label : undefined}
    >
      {/* One line each: Android can otherwise measure a price that fits as two lines. */}
      <Text numberOfLines={1} style={[line, styles.current, { color }]}>
        {current}
      </Text>
      {original ? (
        <Text numberOfLines={1} style={[line, styles.original, { color: secondaryColor }]}>
          {original}
        </Text>
      ) : null}
      {saleOnly ? (
        <Text numberOfLines={1} style={[line, { color: secondaryColor }]}>
          {SALE_TEXT}
        </Text>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  prices: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 6, maxWidth: '100%' },
  largeLine: { fontSize: 15, lineHeight: 20, includeFontPadding: false },
  smallLine: { fontSize: 13, lineHeight: 18, includeFontPadding: false },
  current: { fontWeight: '600' },
  original: { textDecorationLine: 'line-through' },
});

export default ProductPrice;
