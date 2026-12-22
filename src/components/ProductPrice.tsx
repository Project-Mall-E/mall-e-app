import React, { memo } from 'react';
import { View, StyleSheet, StyleProp, TextStyle, ViewStyle } from 'react-native';
import { Text } from './AppText';
import { Ionicons } from '@expo/vector-icons';
import { Product } from '../types';
import { getPriceDisplay } from '../utils/priceDisplay';

interface ProductPriceProps {
  product: Product;
  /** Text style of the current price; the original price and icon scale from its font size. */
  textStyle: StyleProp<TextStyle>;
  /** Color of the sale tag icon. */
  iconColor: string;
  /** Color of the crossed-out original price. */
  originalColor: string;
  /** Layout of the whole line (margins, fixed height). */
  style?: StyleProp<ViewStyle>;
}

const ProductPrice = memo(function ProductPrice({
  product,
  textStyle,
  iconColor,
  originalColor,
  style,
}: ProductPriceProps) {
  const { current, original, onSale } = getPriceDisplay(product);
  const fontSize = StyleSheet.flatten(textStyle)?.fontSize ?? 14;
  const label = original ? `Price ${current}, original price ${original}` : `Price ${current}`;

  return (
    <View style={[styles.row, style]}>
      {onSale ? (
        <View accessible accessibilityRole="image" accessibilityLabel="On sale">
          <Ionicons name="pricetag" size={Math.round(fontSize * 0.85)} color={iconColor} />
        </View>
      ) : null}
      <View style={styles.prices} accessible accessibilityLabel={label}>
        <Text style={[textStyle, styles.current]} numberOfLines={1}>
          {current}
        </Text>
        {original ? (
          <Text
            style={[textStyle, styles.original, { color: originalColor, fontSize: Math.round(fontSize * 0.8) }]}
            numberOfLines={1}
          >
            {original}
          </Text>
        ) : null}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: '100%' },
  prices: { flexDirection: 'row', alignItems: 'baseline', gap: 6, flexShrink: 1 },
  // The line's margins and height belong to the row, not to the two texts in it.
  current: { marginTop: 0, marginBottom: 0, height: undefined },
  original: { fontWeight: '500', textDecorationLine: 'line-through', flexShrink: 1 },
});

export default ProductPrice;
