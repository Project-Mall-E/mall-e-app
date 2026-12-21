// src/components/ProductGrid.tsx
import React, { memo, ReactElement, useCallback, useMemo } from 'react';
import {
  Animated,
  FlatList,
  ListRenderItemInfo,
  NativeScrollEvent,
  NativeSyntheticEvent,
  StyleSheet,
  View,
} from 'react-native';

import EmptyState from './EmptyState';
import ProductCard from './ProductCard';
import { ProductCardSkeleton } from './ProductCardSkeleton';
import HomeProductCard from './HomeProductCard';
import HomeProductCardSkeleton from './HomeProductCardSkeleton';
import { Product } from '../types';
import { useTheme } from '../context/ThemeContext';
import { GRID_CONTENT_TOP_GAP } from './productCardLayout';

const AnimatedProductFlatList = Animated.createAnimatedComponent(FlatList<Product>);
const AnimatedFlatList = Animated.createAnimatedComponent(FlatList<number>);

const SKELETON_PLACEHOLDERS = [0, 1, 2, 3, 4, 5] as const;

const gridCellStyle = StyleSheet.create({
  cardCell: {
    flex: 1,
    minWidth: 0,
  },
});

type GridProductCellProps = {
  product: Product;
  onProductPress: (product: Product) => void;
  onTagPress?: (tag: string) => void;
  numColumns: 2 | 3;
  cardVariant: 'default' | 'imageOnly';
  removeEditMode: boolean;
  onRemoveEditModeChange?: (editing: boolean) => void;
  onRemove?: (product: Product) => void;
  removeLabel?: string;
};

const GridProductCell = memo(function GridProductCell({
  product,
  onProductPress,
  onTagPress,
  numColumns,
  cardVariant,
  removeEditMode,
  onRemoveEditModeChange,
  onRemove,
  removeLabel,
}: GridProductCellProps) {
  return (
    <View style={gridCellStyle.cardCell}>
      <ProductCard
        product={product}
        onPress={onProductPress}
        onTagPress={onTagPress}
        numColumns={numColumns}
        variant={cardVariant}
        removeEditMode={removeEditMode}
        onRemoveEditModeChange={onRemoveEditModeChange}
        onRemove={onRemove}
        removeLabel={removeLabel}
      />
    </View>
  );
});

const GridSkeletonCell = memo(function GridSkeletonCell() {
  return (
    <View style={gridCellStyle.cardCell}>
      <ProductCardSkeleton />
    </View>
  );
});

interface ProductGridProps {
  products: Product[];
  onProductPress: (product: Product) => void;
  onTagPress?: (tag: string) => void;
  loading?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  emptyMessage?: string;
  /** Replaces the default empty state (for a state with a hint and a next-step button). */
  emptyComponent?: ReactElement | null;
  /** Shown above grid / skeleton / empty (single scroll, avoids nested ScrollViews). */
  listHeaderComponent?: ReactElement | null;
  listFooterComponent?: ReactElement | null;
  numColumns?: 2 | 3;
  /** `feed`: one large full-width card per row (Home). `grid` (default): the column grid. */
  layout?: 'grid' | 'feed';
  cardVariant?: 'default' | 'imageOnly';
  /** Long-press enters edit mode (needs `onRemoveEditModeChange`); when true, every tile shows the remove control. */
  removeEditMode?: boolean;
  onRemoveEditModeChange?: (editing: boolean) => void;
  /** Removes a tile's product from the collection the grid shows (grid layout only). */
  onRemove?: (product: Product) => void;
  /** Accessibility label of the remove control. */
  removeLabel?: string;
  /** Extra bottom padding for scroll content (e.g. floating UI above list). */
  contentPaddingBottom?: number;
  onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  scrollEventThrottle?: number;
  /** Android: push the pull-to-refresh spinner below a pinned header of this height. */
  refreshOffset?: number;
  /** Called near the end of the list: load the next page. */
  onEndReached?: () => void;
}

const ProductGrid: React.FC<ProductGridProps> = ({
  products,
  onProductPress,
  onTagPress,
  loading = false,
  refreshing = false,
  onRefresh,
  emptyMessage = 'No products found',
  emptyComponent = null,
  listHeaderComponent = null,
  listFooterComponent = null,
  numColumns = 2,
  layout = 'grid',
  cardVariant = 'default',
  removeEditMode = false,
  onRemoveEditModeChange,
  onRemove,
  removeLabel,
  contentPaddingBottom,
  onScroll,
  scrollEventThrottle = 1,
  refreshOffset,
  onEndReached,
}) => {
  const { colors } = useTheme();
  const s = makeStyles(colors);
  const feed = layout === 'feed';
  const columns = feed ? 1 : numColumns;
  const rowWrapStyle = feed ? undefined : numColumns === 2 ? s.rowTwoCol : s.rowThreeCol;

  const listHeaderWithGap = useMemo(
    () =>
      listHeaderComponent != null ? (
        <>
          {listHeaderComponent}
          <View style={s.gridTopGap} />
        </>
      ) : undefined,
    [listHeaderComponent, s.gridTopGap],
  );

  const skeletonContentStyle = useMemo(
    () => [s.container, listHeaderComponent == null ? s.containerTopPad : null],
    [s.container, s.containerTopPad, listHeaderComponent],
  );

  const productsContentStyle = useMemo(
    () => [
      s.container,
      listHeaderComponent == null ? s.containerTopPad : null,
      products.length === 0 ? s.containerGrow : null,
      contentPaddingBottom != null && contentPaddingBottom > 0
        ? { paddingBottom: 16 + contentPaddingBottom }
        : null,
    ],
    [
      s.container,
      s.containerTopPad,
      s.containerGrow,
      listHeaderComponent,
      products.length,
      contentPaddingBottom,
    ],
  );

  const emptyComp =
    products.length === 0 && !loading ? (
      emptyComponent ?? <EmptyState icon="cube-outline" title={emptyMessage} />
    ) : null;

  const scrollProps = {
    ...(onScroll != null ? { onScroll, scrollEventThrottle } : {}),
    ...(refreshOffset != null ? { progressViewOffset: refreshOffset } : {}),
  };

  const renderSkeletonItem = useCallback(
    () => (feed ? <HomeProductCardSkeleton /> : <GridSkeletonCell />),
    [feed],
  );

  const renderProductItem = useCallback(
    ({ item }: ListRenderItemInfo<Product>) =>
      feed ? (
        <HomeProductCard product={item} onPress={onProductPress} onTagPress={onTagPress} />
      ) : (
      <GridProductCell
        product={item}
        onProductPress={onProductPress}
        onTagPress={onTagPress}
        numColumns={numColumns}
        cardVariant={cardVariant}
        removeEditMode={removeEditMode}
        onRemoveEditModeChange={onRemoveEditModeChange}
        onRemove={onRemove}
        removeLabel={removeLabel}
      />
      ),
    [
      feed,
      onProductPress,
      onTagPress,
      numColumns,
      cardVariant,
      removeEditMode,
      onRemoveEditModeChange,
      onRemove,
      removeLabel,
    ],
  );

  const keyExtractor = useCallback(
    (item: Product, index: number) => `${item.item_link}-${index}`,
    [],
  );

  const skeletonKeyExtractor = useCallback(
    (item: number) => `skeleton-${item}`,
    [],
  );

  if (loading) {
    return (
      <AnimatedFlatList
        style={s.list}
        data={SKELETON_PLACEHOLDERS}
        renderItem={renderSkeletonItem}
        keyExtractor={skeletonKeyExtractor}
        numColumns={columns}
        columnWrapperStyle={rowWrapStyle}
        contentContainerStyle={skeletonContentStyle}
        showsVerticalScrollIndicator={false}
        refreshing={refreshing}
        onRefresh={onRefresh}
        ListHeaderComponent={listHeaderWithGap}
        ListFooterComponent={listFooterComponent ?? undefined}
        {...scrollProps}
      />
    );
  }

  return (
    <AnimatedProductFlatList
      style={s.list}
      data={products}
      renderItem={renderProductItem}
      keyExtractor={keyExtractor}
      numColumns={columns}
      columnWrapperStyle={rowWrapStyle}
      contentContainerStyle={productsContentStyle}
      showsVerticalScrollIndicator={false}
      refreshing={refreshing}
      onRefresh={onRefresh}
      ListHeaderComponent={listHeaderWithGap}
      ListFooterComponent={listFooterComponent ?? undefined}
      ListEmptyComponent={emptyComp}
      {...(onEndReached != null ? { onEndReached, onEndReachedThreshold: 0.6 } : {})}
      {...scrollProps}
    />
  );
};

const makeStyles = (_colors: ReturnType<typeof import('../context/ThemeContext').useTheme>['colors']) =>
  StyleSheet.create({
    list: { flex: 1 },
    container: {
      paddingHorizontal: 16,
      paddingBottom: 16,
    },
    containerTopPad: {
      paddingTop: 16,
    },
    gridTopGap: {
      height: GRID_CONTENT_TOP_GAP,
    },
    containerGrow: {
      flexGrow: 1,
    },
    rowTwoCol: {
      flexDirection: 'row',
      alignItems: 'stretch',
      gap: 16,
    },
    rowThreeCol: {
      flexDirection: 'row',
      alignItems: 'stretch',
      gap: 8,
    },
  });

export default ProductGrid;
