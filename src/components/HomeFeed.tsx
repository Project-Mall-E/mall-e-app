// The Home feed: one virtualized list of photo grid rows.
import React, { ReactElement, useCallback, useMemo } from 'react';
import {
  Animated,
  FlatList,
  ListRenderItemInfo,
  NativeScrollEvent,
  NativeSyntheticEvent,
  StyleSheet,
  View,
} from 'react-native';
import { HomeFeedRow, HomeFeedRowSkeleton } from './HomeFeedRow';
import EmptyState from './EmptyState';
import { Product } from '../types';
import { buildFeedRows, FeedRow } from '../utils/feedRows';
import { FEED } from './feedLayout';
import { HOME_LIST_WINDOW } from './listWindow';
import { GRID_CONTENT_TOP_GAP } from './productCardLayout';

const AnimatedRowList = Animated.createAnimatedComponent(FlatList<FeedRow>);
const AnimatedSkeletonList = Animated.createAnimatedComponent(FlatList<SkeletonRow>);

type SkeletonRow = { key: string; type: FeedRow['type']; largeSide?: 'left' | 'right' };

const SKELETON_ROWS: SkeletonRow[] = [
  { key: 'left', type: 'group', largeSide: 'left' },
  { key: 'full', type: 'full' },
  { key: 'right', type: 'group', largeSide: 'right' },
];

interface HomeFeedProps {
  products: Product[];
  onProductPress: (product: Product) => void;
  loading?: boolean;
  /** More pages are coming, so an unfinished last group is not shown yet. */
  hasMore?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  emptyComponent?: ReactElement | null;
  listHeaderComponent: ReactElement;
  listFooterComponent?: ReactElement | null;
  onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  /** Android: push the pull-to-refresh spinner below a pinned header of this height. */
  refreshOffset?: number;
  onEndReached?: () => void;
  /** Shown once, after the first products. */
  inlineCard?: ReactElement | null;
}

const HomeFeed: React.FC<HomeFeedProps> = ({
  products,
  onProductPress,
  loading = false,
  hasMore = false,
  refreshing = false,
  onRefresh,
  emptyComponent,
  listHeaderComponent,
  listFooterComponent,
  onScroll,
  refreshOffset,
  onEndReached,
  inlineCard,
}) => {
  const rows = useMemo(() => buildFeedRows(products, !hasMore), [products, hasMore]);

  // After the second row, or after the only one.
  const cardRow = Math.min(1, rows.length - 1);
  const renderRow = useCallback(
    ({ item, index }: ListRenderItemInfo<FeedRow>) => (
      <>
        <HomeFeedRow row={item} onProductPress={onProductPress} />
        {index === cardRow ? inlineCard : null}
      </>
    ),
    [onProductPress, inlineCard, cardRow],
  );
  const renderSkeleton = useCallback(
    ({ item }: ListRenderItemInfo<SkeletonRow>) => <HomeFeedRowSkeleton type={item.type} largeSide={item.largeSide} />,
    [],
  );

  const header = (
    <>
      {listHeaderComponent}
      <View style={styles.topGap} />
    </>
  );
  const shared = {
    style: styles.list,
    showsVerticalScrollIndicator: false,
    refreshing,
    onRefresh,
    ListHeaderComponent: header,
    ListFooterComponent: listFooterComponent ?? undefined,
    ...(onScroll != null ? { onScroll, scrollEventThrottle: 1 } : {}),
    ...(refreshOffset != null ? { progressViewOffset: refreshOffset } : {}),
  };

  if (loading) {
    return (
      <AnimatedSkeletonList
        {...shared}
        data={SKELETON_ROWS}
        renderItem={renderSkeleton}
        contentContainerStyle={styles.content}
      />
    );
  }

  return (
    <AnimatedRowList
      {...shared}
      {...HOME_LIST_WINDOW}
      data={rows}
      renderItem={renderRow}
      keyExtractor={row => row.key}
      contentContainerStyle={[styles.content, rows.length === 0 && styles.grow]}
      ListEmptyComponent={emptyComponent ?? <EmptyState icon="cube-outline" title="No products found" />}
      {...(onEndReached != null ? { onEndReached, onEndReachedThreshold: 0.6 } : {})}
    />
  );
};

const styles = StyleSheet.create({
  list: { flex: 1 },
  content: { paddingHorizontal: FEED.sidePad },
  grow: { flexGrow: 1 },
  topGap: { height: GRID_CONTENT_TOP_GAP },
});

export default HomeFeed;
