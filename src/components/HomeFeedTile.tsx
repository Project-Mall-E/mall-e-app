// One product in the Home photo grid: the photo with a heart on it, and the text under it.
import React, { memo, useCallback, useState } from 'react';
import { View, StyleSheet, Pressable } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './AppText';
import { Product } from '../types';
import { useUser } from '../context/UserContext';
import { lightColors, useTheme } from '../context/ThemeContext';
import { getPriceDisplay } from '../utils/priceDisplay';
import { formatStoreName } from '../utils/storeName';
import { FEED } from './feedLayout';

/** `large` shows the store and bigger text; `small` shows the name and price only. */
export type FeedTileVariant = 'large' | 'small';

interface HomeFeedTileProps {
  product: Product;
  variant: FeedTileVariant;
  width: number;
  /** Height of the photo. With `stretch`, the least height. */
  height: number;
  /** Lets the photo grow so the text ends level with the column beside it. */
  stretch?: boolean;
  onPress: (product: Product) => void;
}

const HomeFeedTile = memo(function HomeFeedTile({
  product,
  variant,
  width,
  height,
  stretch = false,
  onPress,
}: HomeFeedTileProps) {
  const { isFavorite, toggleFavorite } = useUser();
  const { colors } = useTheme();
  const favorite = isFavorite(product);
  const uri = product.item_image_link;
  // Remembers which photo failed, so a reused tile tries its next photo.
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const large = variant === 'large';
  const store = formatStoreName(product.store);
  const { current, original } = getPriceDisplay(product);
  const label = [store, product.item_name, `Price ${current}`, original ? `original price ${original}` : null]
    .filter(Boolean)
    .join(', ');

  const openDetails = useCallback(() => onPress(product), [onPress, product]);
  const handleFavoritePress = useCallback(() => toggleFavorite(product), [toggleFavorite, product]);

  return (
    <View style={[{ width }, stretch && styles.grow]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={openDetails}
        style={stretch ? styles.grow : undefined}
      >
        <View
          testID="home-tile-photo"
          style={[styles.photo, { backgroundColor: colors.border }, stretch ? [styles.grow, { minHeight: height }] : { height }]}
        >
          {uri && uri !== failedUri ? (
            <Image
              source={{ uri }}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              contentPosition="top"
              cachePolicy="memory-disk"
              onError={() => setFailedUri(uri)}
            />
          ) : (
            <View testID="home-tile-placeholder" style={styles.placeholder}>
              <Ionicons name="image-outline" size={24} color={colors.textTertiary} />
            </View>
          )}
        </View>
        <View style={styles.text}>
          {large ? (
            <Text style={[styles.smallLine, { color: colors.textSecondary }]} numberOfLines={1}>
              {store}
            </Text>
          ) : null}
          <Text style={[large ? styles.largeLine : styles.smallLine, { color: colors.text }]} numberOfLines={1}>
            {product.item_name}
          </Text>
          {/* A long original price wraps to a second line; the current price is never cut. */}
          <View style={styles.prices}>
            {/* One line each: Android can otherwise measure a price that fits as two lines. */}
            <Text
              numberOfLines={1}
              style={[large ? styles.largeLine : styles.smallLine, styles.price, { color: colors.text }]}
            >
              {current}
            </Text>
            {original ? (
              <Text
                numberOfLines={1}
                style={[large ? styles.largeLine : styles.smallLine, styles.original, { color: colors.textSecondary }]}
              >
                {original}
              </Text>
            ) : null}
          </View>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={favorite ? 'Remove from favorites' : 'Save to favorites'}
        style={styles.heartTouch}
        onPress={handleFavoritePress}
      >
        <View style={styles.heartCircle}>
          {/* The circle is white in both modes, so the heart takes the light palette. */}
          <Ionicons
            name={favorite ? 'heart' : 'heart-outline'}
            size={17}
            color={favorite ? lightColors.primary : lightColors.text}
          />
        </View>
      </Pressable>
    </View>
  );
});

const HEART_TOUCH = 44;
const HEART_CIRCLE = 30;

const styles = StyleSheet.create({
  grow: { flexGrow: 1 },
  photo: { borderRadius: FEED.radius, overflow: 'hidden' },
  placeholder: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  text: { marginTop: FEED.textTopGap },
  smallLine: { fontSize: 13, lineHeight: 18, includeFontPadding: false },
  largeLine: { fontSize: 15, lineHeight: 20, includeFontPadding: false },
  prices: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 6 },
  price: { fontWeight: '600' },
  original: { textDecorationLine: 'line-through' },
  heartTouch: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: HEART_TOUCH,
    height: HEART_TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heartCircle: {
    width: HEART_CIRCLE,
    height: HEART_CIRCLE,
    borderRadius: HEART_CIRCLE / 2,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default HomeFeedTile;
