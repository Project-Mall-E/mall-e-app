// One product in the Home photo grid: the photo with a heart on it, and the text under it.
import React, { memo, useCallback, useState } from 'react';
import { View, StyleSheet, Pressable } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { Product } from '../types';
import { useUser } from '../context/UserContext';
import { useTheme } from '../context/ThemeContext';
import { productImageSource } from '../utils/productImage';
import HeartButton from './HeartButton';
import ProductTileText, { productLabel } from './ProductTileText';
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
  const label = productLabel(product);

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
          {!uri || uri !== failedUri ? (
            <Image
              source={productImageSource(uri)}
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
        <ProductTileText product={product} size={variant} />
      </Pressable>
      <HeartButton favorite={favorite} onPress={handleFavoritePress} />
    </View>
  );
});

const styles = StyleSheet.create({
  grow: { flexGrow: 1 },
  photo: { borderRadius: FEED.radius, overflow: 'hidden' },
  placeholder: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});

export default HomeFeedTile;
