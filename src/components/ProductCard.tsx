import React, { memo, useCallback } from 'react';
import { View, StyleSheet, Pressable, useWindowDimensions } from 'react-native';
import { Text } from './AppText';
import { Product } from '../types';
import { useIsFavorite, useUserActions } from '../context/UserContext';
import { useTheme } from '../context/ThemeContext';
import { formatStoreName } from '../utils/storeName';
import { getPriceDisplay, hasPriceDropped } from '../utils/priceDisplay';
import { FEED } from './feedLayout';
import { getProductCardWidth } from './productCardLayout';
import ProductPhoto from './ProductPhoto';
import HeartButton, { PhotoButton } from './HeartButton';
import ProductTileText, { productLabel } from './ProductTileText';

/** Platform-typical long-press delay (matches RN `Pressable` default; ~400–500ms is common on iOS/Android). */
const LONG_PRESS_REMOVE_MS = 500;

interface ProductCardProps {
  product: Product;
  onPress: (product: Product) => void;
  /** Image-only tile: no heart, store line, name or price (e.g. profile favorites grid). */
  variant?: 'default' | 'imageOnly';
  /** With `onRemoveEditModeChange`, long-press enters edit mode (all tiles show remove). */
  removeEditMode?: boolean;
  onRemoveEditModeChange?: (editing: boolean) => void;
  /** Removes the product from the collection on screen. */
  onRemove?: (product: Product) => void;
  removeLabel?: string;
}

const PRESSED_CARD_STYLE = { opacity: 0.7 } as const;

export const UNAVAILABLE_LABEL = 'No longer available';
export const PRICE_DROPPED_LABEL = 'Price dropped';

/** What a screen reader says for a tile that shows only the photo. */
function getPhotoTileLabel(product: Product): string {
  const { current, original } = getPriceDisplay(product);
  return [
    formatStoreName(product.store),
    product.item_name,
    current ? `price ${current}` : '',
    original ? `original price ${original}` : '',
    product.unavailable ? UNAVAILABLE_LABEL : '',
    hasPriceDropped(product) ? PRICE_DROPPED_LABEL : '',
  ]
    .filter(Boolean)
    .join(', ');
}

const ProductCard = memo(function ProductCard({
  product,
  onPress,
  variant = 'default',
  removeEditMode = false,
  onRemoveEditModeChange,
  onRemove,
  removeLabel = 'Remove',
}: ProductCardProps) {
  const { toggleFavorite } = useUserActions();
  const { colors } = useTheme();
  const favorite = useIsFavorite(product.item_link);
  const imageOnly = variant === 'imageOnly';
  const { width: windowWidth } = useWindowDimensions();
  // Photo-only tiles are in the three column grid, full cards in the two column one.
  const photoWidth = getProductCardWidth(imageOnly ? 3 : 2, windowWidth);

  const dropped = hasPriceDropped(product);

  const handleFavoritePress = useCallback(() => {
    toggleFavorite(product);
  }, [toggleFavorite, product]);

  const handleCardPress = useCallback(() => {
    if (!removeEditMode) {
      onPress(product);
    }
  }, [removeEditMode, onPress, product]);

  const handleLongPress =
    onRemoveEditModeChange && !removeEditMode ? () => onRemoveEditModeChange(true) : undefined;

  // Each button is beside the card's Pressable, not inside it, so a screen reader can reach it.
  return (
    <View style={imageOnly ? styles.imageOnlyCard : styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          imageOnly
            ? getPhotoTileLabel(product)
            : [
                productLabel(product),
                product.unavailable ? UNAVAILABLE_LABEL : '',
                dropped ? PRICE_DROPPED_LABEL : '',
              ]
                .filter(Boolean)
                .join(', ')
        }
        style={({ pressed }) => (pressed ? PRESSED_CARD_STYLE : null)}
        delayLongPress={LONG_PRESS_REMOVE_MS}
        onLongPress={handleLongPress}
        onPress={handleCardPress}
      >
        <View>
          <ProductPhoto
            link={product.item_image_link}
            width={photoWidth}
            style={[styles.photo, { backgroundColor: colors.border }]}
            contentFit="cover"
            contentPosition="top"
            cachePolicy="memory-disk"
          />
          {dropped ? (
            // On the photo, because the three column grid shows no price.
            <View style={[styles.dropped, { backgroundColor: colors.primary }]}>
              <Text style={[styles.droppedText, { color: colors.primaryText }]}>
                {PRICE_DROPPED_LABEL}
              </Text>
            </View>
          ) : null}
        </View>
        {product.unavailable ? (
          // Over the photo, so the tile keeps the height of the others.
          <View style={[styles.unavailable, { backgroundColor: colors.surfaceRaised }]}>
            <Text style={[styles.unavailableText, { color: colors.text }]}>{UNAVAILABLE_LABEL}</Text>
          </View>
        ) : null}
        {imageOnly ? null : <ProductTileText product={product} size="large" />}
      </Pressable>
      {removeEditMode ? (
        <PhotoButton
          icon="remove-circle-outline"
          label={
            imageOnly
              ? `${removeLabel}: ${formatStoreName(product.store)}, ${product.item_name}`
              : removeLabel
          }
          onPress={() => onRemove?.(product)}
        />
      ) : imageOnly ? null : (
        <HeartButton favorite={favorite} onPress={handleFavoritePress} />
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  card: { width: '100%', marginBottom: FEED.groupGap },
  imageOnlyCard: { width: '100%', marginBottom: FEED.columnGap },
  photo: { width: '100%', aspectRatio: 4 / 5, borderRadius: FEED.radius },
  dropped: {
    position: 'absolute',
    left: 4,
    bottom: 4,
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: 4,
  },
  droppedText: { fontSize: 11, fontWeight: '600' },
  unavailable: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingVertical: 4,
    paddingHorizontal: 4,
    borderTopLeftRadius: FEED.radius,
    borderTopRightRadius: FEED.radius,
  },
  unavailableText: { fontSize: 11, fontWeight: '600', textAlign: 'center' },
});

export default ProductCard;
