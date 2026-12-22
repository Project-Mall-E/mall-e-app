import React, { memo, useCallback } from 'react';
import { View, StyleSheet, Pressable, useWindowDimensions } from 'react-native';
import { Text } from './AppText';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { Product } from '../types';
import { useUser } from '../context/UserContext';
import { useTheme, darkColors } from '../context/ThemeContext';
import {
  getProductCardWidth,
  PRODUCT_CARD_IMAGE,
  PRODUCT_CARD_TEXT,
} from './productCardLayout';
import { formatStoreName } from '../utils/storeName';
import ProductPrice from './ProductPrice';
import { getPriceDisplay } from '../utils/priceDisplay';
import { formatTagLabel } from '../utils/searchFilters';

/** Platform-typical long-press delay (matches RN `Pressable` default; ~400–500ms is common on iOS/Android). */
const LONG_PRESS_REMOVE_MS = 500;

interface ProductCardProps {
  product: Product;
  onPress: (product: Product) => void;
  onTagPress?: (tag: string) => void;
  /** Grid column count; width is `(screenWidth - 48) / numColumns` to match ProductGrid padding and gaps. */
  numColumns?: 2 | 3;
  /** Image-only tile: no heart, store line, title, price, or tags (e.g. profile favorites grid). */
  variant?: 'default' | 'imageOnly';
  /** With `onRemoveEditModeChange`, long-press enters edit mode (all tiles show remove). */
  removeEditMode?: boolean;
  onRemoveEditModeChange?: (editing: boolean) => void;
  /** Removes the product from the collection on screen. */
  onRemove?: (product: Product) => void;
  removeLabel?: string;
}

const titleBlockHeight =
  PRODUCT_CARD_TEXT.titleLineHeight * PRODUCT_CARD_TEXT.titleMaxLines;

const PRESSED_CARD_STYLE = { opacity: 0.7 } as const;

/** What a screen reader says for a tile that shows only the photo. */
function getPhotoTileLabel(product: Product): string {
  const { current, original } = getPriceDisplay(product);
  return [
    formatStoreName(product.store),
    product.item_name,
    current ? `price ${current}` : '',
    original ? `original price ${original}` : '',
  ]
    .filter(Boolean)
    .join(', ');
}

const ProductCard = memo(function ProductCard({
  product,
  onPress,
  onTagPress,
  numColumns = 2,
  variant = 'default',
  removeEditMode = false,
  onRemoveEditModeChange,
  onRemove,
  removeLabel,
}: ProductCardProps) {
  const { isFavorite, toggleFavorite } = useUser();
  const { colors, dark } = useTheme();
  const favorite = isFavorite(product);
  const cardWidth = getProductCardWidth(numColumns);
  // The text slots are fixed so a row lines up; they must grow with the phone's font size.
  const { fontScale } = useWindowDimensions();
  const s = makeStyles(colors, dark, cardWidth, variant, fontScale);

  const cardStyle = useCallback(
    ({ pressed }: { pressed: boolean }) =>
      [s.card, pressed ? PRESSED_CARD_STYLE : null],
    [s.card],
  );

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

  const removeButton = (
    style: typeof s.removeButton | typeof s.favoriteButton,
    color: string,
    label: string | undefined = removeLabel,
  ) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      style={style}
      onPress={() => onRemove?.(product)}
    >
      <Ionicons name="remove-circle-outline" size={style === s.favoriteButton ? 20 : 26} color={color} />
    </Pressable>
  );

  if (variant === 'imageOnly') {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={getPhotoTileLabel(product)}
        style={cardStyle}
        delayLongPress={LONG_PRESS_REMOVE_MS}
        onLongPress={handleLongPress}
        onPress={handleCardPress}
      >
        <Image
          source={{ uri: product.item_image_link }}
          style={s.imageOnlyImage}
          contentFit="cover"
          cachePolicy="memory-disk"
        />
        {removeEditMode
          ? removeButton(
              s.removeButton,
              colors.textSecondary,
              removeLabel && `${removeLabel}: ${formatStoreName(product.store)}, ${product.item_name}`,
            )
          : null}
      </Pressable>
    );
  }

  return (
    <Pressable
      style={cardStyle}
      delayLongPress={LONG_PRESS_REMOVE_MS}
      onLongPress={handleLongPress}
      onPress={handleCardPress}
    >
      <View style={s.imageContainer}>
        <Image
          source={{ uri: product.item_image_link }}
          style={s.image}
          contentFit="cover"
          cachePolicy="memory-disk"
        />
        {removeEditMode ? (
          removeButton(s.favoriteButton, colors.inverseText)
        ) : (
          <Pressable
            style={s.favoriteButton}
            onPress={handleFavoritePress}
          >
            <Ionicons
              name={favorite ? 'heart' : 'heart-outline'}
              size={20}
              color={favorite ? darkColors.primary : colors.inverseText}
            />
          </Pressable>
        )}
      </View>
      <View style={s.info}>
        <Text style={s.storeName} numberOfLines={1}>
          {formatStoreName(product.store)}
        </Text>
        <Text style={s.itemName} numberOfLines={2}>
          {product.item_name}
        </Text>
        <ProductPrice
          product={product}
          textStyle={s.price}
          style={s.priceLine}
          iconColor={colors.tabActive}
          originalColor={colors.textSecondary}
        />
        <View style={s.tagsContainer}>
          {/* At large font sizes only one tag fits a column without being cut off. */}
          {product.tags.slice(0, fontScale > 1.15 ? 1 : 2).map(tag => (
            <Pressable
              key={tag}
              accessibilityRole="button"
              accessibilityLabel={`Search for ${formatTagLabel(tag)}`}
              style={s.tag}
              onPress={() => !removeEditMode && onTagPress?.(tag)}
            >
              <Text style={s.tagText} numberOfLines={1}>
                {formatTagLabel(tag)}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
    </Pressable>
  );
});

const makeStyles = (
  colors: ReturnType<typeof useTheme>['colors'],
  dark: boolean,
  cardWidth: number,
  variant: 'default' | 'imageOnly',
  fontScale: number,
) =>
  StyleSheet.create({
    card: {
      width: variant === 'imageOnly' ? cardWidth : '100%',
      backgroundColor: variant === 'imageOnly' ? colors.surface : 'transparent',
      borderRadius: variant === 'imageOnly' ? 8 : 0,
      borderCurve: 'continuous',
      marginBottom:
        variant === 'imageOnly' ? 8 : PRODUCT_CARD_TEXT.cardMarginBottom,
      overflow: variant === 'imageOnly' ? 'hidden' : 'visible',
      boxShadow: variant === 'imageOnly' ? '0 1px 2px rgba(0, 0, 0, 0.06)' : undefined,
    },
    imageOnlyImage: {
      width: '100%',
      aspectRatio: 1,
    },
    removeButton: {
      position: 'absolute',
      top: 8,
      right: 8,
      width: 36,
      height: 36,
      borderRadius: 18,
      borderCurve: 'continuous',
      backgroundColor: 'rgba(0, 0, 0, 0.3)',
      justifyContent: 'center',
      alignItems: 'center',
    },
    imageContainer: {
      position: 'relative',
      width: '100%',
      aspectRatio: 5 / 6,
      borderRadius: PRODUCT_CARD_IMAGE.borderRadius,
      borderCurve: 'continuous',
      overflow: 'hidden',
    },
    image: {
      width: '100%',
      height: '100%',
    },
    favoriteButton: {
      position: 'absolute',
      top: 10,
      right: 10,
      width: 32,
      height: 32,
      borderRadius: 16,
      borderCurve: 'continuous',
      backgroundColor: 'rgba(80, 80, 80, 0.55)',
      borderWidth: 1.5,
      borderColor: 'rgba(255, 255, 255, 0.85)',
      justifyContent: 'center',
      alignItems: 'center',
    },
    info: {
      paddingTop: PRODUCT_CARD_TEXT.infoPaddingTop,
    },
    storeName: {
      fontSize: 12,
      color: colors.text,
      fontWeight: '600',
      letterSpacing: 0.2,
      lineHeight: PRODUCT_CARD_TEXT.storeLineHeight,
      height: PRODUCT_CARD_TEXT.storeLineHeight * fontScale,
      marginBottom: PRODUCT_CARD_TEXT.storeMarginBottom,
      includeFontPadding: false,
    },
    itemName: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.text,
      marginBottom: PRODUCT_CARD_TEXT.titleMarginBottom,
      lineHeight: PRODUCT_CARD_TEXT.titleLineHeight,
      height: titleBlockHeight * fontScale,
      includeFontPadding: false,
    },
    price: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.text,
      lineHeight: PRODUCT_CARD_TEXT.priceLineHeight,
      includeFontPadding: false,
    },
    priceLine: {
      height: PRODUCT_CARD_TEXT.priceLineHeight * fontScale,
      marginBottom: PRODUCT_CARD_TEXT.priceMarginBottom,
      overflow: 'hidden',
    },
    tagsContainer: {
      flexDirection: 'row',
      flexWrap: 'nowrap',
      gap: 6,
      height: PRODUCT_CARD_TEXT.tagsRowHeight * fontScale,
      overflow: 'hidden',
    },
    tag: {
      backgroundColor: colors.tagBg,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 999,
      borderCurve: 'continuous',
      flexShrink: 1,
    },
    tagText: {
      fontSize: 11,
      fontWeight: '500',
      color: colors.text,
    },
  });

export default ProductCard;
