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
import { Ionicons } from '@expo/vector-icons';
import { Product } from '../types';
import { useTheme, darkColors } from '../context/ThemeContext';
import { useUser } from '../context/UserContext';
import ProductPrice from './ProductPrice';
import { formatStoreName } from '../utils/storeName';

const THUMB_HEIGHT = 200;
const THUMB_WIDTH = Math.round(THUMB_HEIGHT * 0.65);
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
        <View style={[styles.thumbWrap, { backgroundColor: colors.surface }]}>
          <Image
            source={{ uri: product.item_image_link }}
            style={styles.thumbImage}
            contentFit="cover"
            transition={120}
          />
        </View>
        <Text style={[styles.store, { color: colors.textTertiary }]} numberOfLines={1}>
          {formatStoreName(product.store)}
        </Text>
        <Text style={[styles.name, { color: colors.text }]} numberOfLines={2}>
          {product.item_name}
        </Text>
        <ProductPrice
          product={product}
          textStyle={[styles.price, { color: colors.text }]}
          style={styles.priceLine}
          iconColor={colors.tabActive}
          originalColor={colors.textSecondary}
        />
      </Pressable>
      <Pressable
        onPress={handleFavorite}
        style={styles.heart}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={favorite ? 'Remove from favorites' : 'Add to favorites'}
      >
        <Ionicons
          name={favorite ? 'heart' : 'heart-outline'}
          size={18}
          color={favorite ? darkColors.primary : colors.inverseText}
        />
      </Pressable>
    </View>
  );
});

const SkeletonItem = memo(function SkeletonItem() {
  const { colors } = useTheme();
  return (
    <View style={styles.card} testID="discovery-skeleton">
      <View style={[styles.thumbWrap, { backgroundColor: colors.border }]} />
      <View style={[styles.skeletonLine, { backgroundColor: colors.border, width: '60%' }]} />
      <View style={[styles.skeletonLine, { backgroundColor: colors.border, width: '90%' }]} />
      <View style={[styles.skeletonLine, { backgroundColor: colors.border, width: '40%' }]} />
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
      {eyebrow ? (
        <Text style={[styles.eyebrow, { color: colors.textTertiary }]}>{eyebrow}</Text>
      ) : null}
      <View style={styles.headerRow}>
        <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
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
          <Text style={[styles.emptyMessage, { color: colors.textTertiary }]}>{emptyMessage}</Text>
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
  section: {
    marginBottom: 28,
  },
  eyebrow: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.3,
    marginBottom: 6,
    textTransform: 'uppercase',
  },
  headerRow: {
    marginBottom: 12,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
  },
  rowContent: {
    paddingVertical: 2,
  },
  separator: { width: 12 },
  card: { width: THUMB_WIDTH },
  thumbWrap: {
    width: THUMB_WIDTH,
    height: THUMB_HEIGHT,
    borderRadius: 12,
    overflow: 'hidden',
    marginBottom: 8,
  },
  heart: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(80, 80, 80, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  store: { fontSize: 11, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.3 },
  name: { fontSize: 14, fontWeight: '600', lineHeight: 18, marginTop: 2 },
  price: { fontSize: 14, fontWeight: '700' },
  priceLine: { marginTop: 2 },
  skeletonRow: { flexDirection: 'row', gap: 12, paddingVertical: 2 },
  skeletonLine: { height: 10, borderRadius: 5, marginTop: 8 },
  thumbImage: {
    width: '100%',
    height: '100%',
  },
  emptyMessage: {
    fontSize: 14,
    lineHeight: 20,
    paddingVertical: 4,
  },
});

export default DiscoverySection;
