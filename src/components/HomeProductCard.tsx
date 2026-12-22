// Large full-width product card for Home, in the style of a social feed post.
import React, { memo, useCallback } from 'react';
import { View, StyleSheet, Pressable } from 'react-native';
import { Text } from './AppText';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { Product } from '../types';
import { useUser } from '../context/UserContext';
import { useTheme } from '../context/ThemeContext';
import StoreFollowButton from './StoreFollowButton';
import ProductPrice from './ProductPrice';
import { FEED_CARD } from './productCardLayout';
import { formatTagLabel } from '../utils/searchFilters';

interface HomeProductCardProps {
  product: Product;
  onPress: (product: Product) => void;
  onTagPress?: (tag: string) => void;
}

const HomeProductCard = memo(function HomeProductCard({
  product,
  onPress,
  onTagPress,
}: HomeProductCardProps) {
  const { isFavorite, toggleFavorite } = useUser();
  const { colors } = useTheme();
  const favorite = isFavorite(product);

  const openDetails = useCallback(() => onPress(product), [onPress, product]);
  const handleFavoritePress = useCallback(() => toggleFavorite(product), [toggleFavorite, product]);

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <StoreFollowButton store={product.store} color={colors.text} />
      </View>
      <Pressable accessibilityLabel={`Open ${product.item_name}`} onPress={openDetails}>
        <Image
          source={{ uri: product.item_image_link }}
          style={[styles.image, { backgroundColor: colors.border }]}
          contentFit="cover"
          cachePolicy="memory-disk"
        />
      </Pressable>
      <View style={styles.actionRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={favorite ? 'Remove from favorites' : 'Save to favorites'}
          hitSlop={8}
          style={styles.heart}
          onPress={handleFavoritePress}
        >
          <Ionicons
            name={favorite ? 'heart' : 'heart-outline'}
            size={28}
            color={favorite ? colors.error : colors.text}
          />
        </Pressable>
        <ProductPrice
          product={product}
          textStyle={[styles.price, { color: colors.text }]}
          iconColor={colors.tabActive}
          originalColor={colors.textSecondary}
        />
      </View>
      <Pressable onPress={openDetails} style={styles.textBlock}>
        <Text style={[styles.name, { color: colors.text }]} numberOfLines={FEED_CARD.nameMaxLines}>
          {product.item_name}
        </Text>
      </Pressable>
      <View style={[styles.textBlock, styles.tagsRow]}>
        {product.tags.slice(0, 3).map((tag, index) => (
          <Pressable
            key={`${tag}-${index}`}
            accessibilityRole="button"
            accessibilityLabel={`Search for ${formatTagLabel(tag)}`}
            style={[styles.tag, { backgroundColor: colors.tagBg }]}
            onPress={() => onTagPress?.(tag)}
          >
            <Text style={[styles.tagText, { color: colors.text }]} numberOfLines={1}>
              {formatTagLabel(tag)}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  card: { width: '100%', marginBottom: FEED_CARD.cardMarginBottom },
  header: {
    minHeight: FEED_CARD.headerHeight,
    paddingHorizontal: FEED_CARD.headerPaddingHorizontal,
    justifyContent: 'center',
  },
  image: { width: '100%', aspectRatio: FEED_CARD.imageAspectRatio },
  actionRow: {
    minHeight: FEED_CARD.actionRowHeight,
    paddingHorizontal: FEED_CARD.textPaddingHorizontal,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heart: { justifyContent: 'center' },
  price: { fontSize: 18, fontWeight: '700' },
  textBlock: { paddingHorizontal: FEED_CARD.textPaddingHorizontal },
  name: { fontSize: 15, fontWeight: '600', lineHeight: FEED_CARD.nameLineHeight, includeFontPadding: false },
  tagsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: FEED_CARD.tagsRowHeight,
    marginTop: 6,
    overflow: 'hidden',
  },
  tag: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderCurve: 'continuous',
    flexShrink: 1,
  },
  tagText: { fontSize: 11, fontWeight: '500' },
});

export default HomeProductCard;
