import React, { memo, useCallback } from 'react';
import {
  View,
  StyleSheet,
  Pressable,
  FlatList,
  ListRenderItemInfo,
} from 'react-native';
import { Text } from './AppText';
import { Image } from 'expo-image';
import { Product } from '../types';
import { useTheme } from '../context/ThemeContext';
import { productImageSource } from '../utils/productImage';
import { useUser } from '../context/UserContext';
import HeartButton from './HeartButton';
import ProductTileText, { ProductTileTextSkeleton } from './ProductTileText';
import { FEED } from './feedLayout';

const THUMB_WIDTH = 148;
const THUMB_HEIGHT = Math.round(THUMB_WIDTH * 1.25);
const SKELETON_COUNT = 4;

type DiscoverySectionProps = {
  title: string;
  eyebrow?: string;
  products: Product[];
  onProductPress: (product: Product) => void;
  emptyMessage?: string;
  loading?: boolean;
};

const ThumbItem = memo(function ThumbItem({
  product,
  onPress,
}: {
  product: Product;
  onPress: (p: Product) => void;
}) {
  const { colors } = useTheme();
  const { isFavorite, toggleFavorite } = useUser();
  const favorite = isFavorite(product);
  const handlePress = useCallback(() => {
    onPress(product);
  }, [onPress, product]);
  const handleFavorite = useCallback(() => {
    toggleFavorite(product);
  }, [toggleFavorite, product]);

  return (
    <View style={styles.card}>
      <Pressable
        onPress={handlePress}
        accessibilityRole="button"
        accessibilityLabel={product.item_name}
      >
        <Image
          source={productImageSource(product.item_image_link)}
          style={[styles.thumb, { backgroundColor: colors.border }]}
          contentFit="cover"
          contentPosition="top"
          transition={120}
        />
        <ProductTileText product={product} size="small" showStore />
      </Pressable>
      <HeartButton favorite={favorite} onPress={handleFavorite} saveLabel="Add to favorites" />
    </View>
  );
});

const SkeletonItem = memo(function SkeletonItem() {
  const { colors } = useTheme();
  return (
    <View style={styles.card} testID="discovery-skeleton">
      <View style={[styles.thumb, { backgroundColor: colors.border }]} />
      <ProductTileTextSkeleton size="small" showStore />
    </View>
  );
});

const SKELETON_ITEMS = Array.from({ length: SKELETON_COUNT }, (_, i) => i);

const Separator = () => <View style={styles.separator} />;

const DiscoverySection = memo(function DiscoverySection({
  title,
  eyebrow,
  products,
  onProductPress,
  emptyMessage,
  loading = false,
}: DiscoverySectionProps) {
  const { colors } = useTheme();

  const renderItem = useCallback(
    ({ item }: ListRenderItemInfo<Product>) => (
      <ThumbItem product={item} onPress={onProductPress} />
    ),
    [onProductPress]
  );

  const keyExtractor = useCallback(
    (item: Product, index: number) => `${item.item_link}-${index}`,
    []
  );

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        {eyebrow ? (
          <Text style={[styles.eyebrow, { color: colors.textSecondary }]}>{eyebrow}</Text>
        ) : null}
        <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
          {title}
        </Text>
      </View>
      {loading ? (
        <View style={styles.skeletonRow}>
          {SKELETON_ITEMS.map(i => (
            <SkeletonItem key={i} />
          ))}
        </View>
      ) : products.length === 0 ? (
        emptyMessage ? (
          <Text style={[styles.emptyMessage, { color: colors.textSecondary }]}>{emptyMessage}</Text>
        ) : null
      ) : (
        <FlatList
          horizontal
          data={products}
          renderItem={renderItem}
          keyExtractor={keyExtractor}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.rowContent}
          ItemSeparatorComponent={Separator}
        />
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  section: { marginBottom: 32 },
  header: { paddingHorizontal: FEED.sidePad, marginBottom: 12 },
  eyebrow: { fontSize: 13, lineHeight: 18 },
  title: { fontSize: 20, fontWeight: '600' },
  // The row runs to the screen edges; its first card lines up with the title.
  rowContent: { paddingHorizontal: FEED.sidePad },
  separator: { width: FEED.columnGap },
  card: { width: THUMB_WIDTH },
  thumb: { width: THUMB_WIDTH, height: THUMB_HEIGHT, borderRadius: FEED.radius },
  skeletonRow: { flexDirection: 'row', gap: FEED.columnGap, paddingHorizontal: FEED.sidePad, overflow: 'hidden' },
  emptyMessage: { fontSize: 14, lineHeight: 20, paddingHorizontal: FEED.sidePad },
});

export default DiscoverySection;
