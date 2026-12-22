// The text under a product photo (store, name, prices) and its loading placeholder.
import React from 'react';
import { View, StyleSheet, useWindowDimensions } from 'react-native';
import { Text } from './AppText';
import { useTheme } from '../context/ThemeContext';
import { getPriceDisplay } from '../utils/priceDisplay';
import { formatStoreName } from '../utils/storeName';
import { Product } from '../types';
import { FEED } from './feedLayout';
import ProductPrice from './ProductPrice';

export type TileTextSize = 'large' | 'small';

/** What a screen reader says for a product tile. */
export function productLabel(product: Product): string {
  const { current, original, onSale } = getPriceDisplay(product);
  return [
    formatStoreName(product.store),
    product.item_name,
    `Price ${current}`,
    original ? `original price ${original}` : null,
    onSale && !original ? 'on sale' : null,
  ]
    .filter(Boolean)
    .join(', ');
}

interface ProductTileTextProps {
  product: Product;
  size: TileTextSize;
  showStore?: boolean;
}

export default function ProductTileText({ product, size, showStore = size === 'large' }: ProductTileTextProps) {
  const { colors } = useTheme();
  const main = size === 'large' ? styles.largeLine : styles.smallLine;

  return (
    <View style={styles.text}>
      {showStore ? (
        <Text style={[styles.smallLine, { color: colors.textSecondary }]} numberOfLines={1}>
          {formatStoreName(product.store)}
        </Text>
      ) : null}
      <Text style={[main, { color: colors.text }]} numberOfLines={1}>
        {product.item_name}
      </Text>
      <ProductPrice announce={false} product={product} size={size} color={colors.text} secondaryColor={colors.textSecondary} />
    </View>
  );
}

/** Bars in the places of the text lines, so nothing moves when the products arrive. */
export function ProductTileTextSkeleton({ size, showStore = size === 'large' }: { size: TileTextSize; showStore?: boolean }) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const main = size === 'large' ? 20 : 18;
  // Each bar sits in a slot as tall as the text line it stands for.
  const line = (lineHeight: number, width: '40%' | '60%' | '80%') => (
    <View style={[styles.slot, { height: lineHeight * fontScale }]}>
      <View style={[styles.bar, { width, backgroundColor: colors.border }]} />
    </View>
  );

  return (
    <View style={styles.text}>
      {showStore ? line(18, '40%') : null}
      {line(main, '80%')}
      {line(main, '60%')}
    </View>
  );
}

const styles = StyleSheet.create({
  text: { marginTop: FEED.textTopGap },
  smallLine: { fontSize: 13, lineHeight: 18, includeFontPadding: false },
  largeLine: { fontSize: 15, lineHeight: 20, includeFontPadding: false },
  slot: { justifyContent: 'center' },
  bar: { height: 10, borderRadius: 4 },
});
