// One row of the Home photo grid, and its loading placeholder with the same shape.
import React, { memo, useEffect, useRef } from 'react';
import { View, StyleSheet, Animated, useWindowDimensions } from 'react-native';
import HomeFeedTile, { FeedTileVariant } from './HomeFeedTile';
import { Product } from '../types';
import { useTheme } from '../context/ThemeContext';
import { FeedRow } from '../utils/feedRows';
import { FEED, feedSizes } from './feedLayout';

type RenderTile = (slot: {
  variant: FeedTileVariant;
  size: { width: number; height: number };
  stretch?: boolean;
  index: number;
}) => React.ReactNode;

/** Places the tiles of a row; the products and the placeholders share it, so nothing moves on load. */
function RowFrame({
  type,
  largeSide,
  tile,
}: {
  type: FeedRow['type'];
  largeSide?: 'left' | 'right';
  tile: RenderTile;
}) {
  const { width } = useWindowDimensions();
  const sizes = feedSizes(width);
  if (type === 'full') {
    return <View style={styles.row}>{tile({ variant: 'large', size: sizes.full, index: 0 })}</View>;
  }
  if (type === 'pair') {
    return (
      <View style={styles.row}>
        {tile({ variant: 'small', size: sizes.pair, stretch: true, index: 0 })}
        {tile({ variant: 'small', size: sizes.pair, stretch: true, index: 1 })}
      </View>
    );
  }
  return (
    <View style={[styles.row, largeSide === 'right' && styles.mirrored]}>
      {tile({ variant: 'large', size: sizes.large, stretch: true, index: 0 })}
      <View style={styles.smallColumn}>
        {tile({ variant: 'small', size: sizes.small, index: 1 })}
        {tile({ variant: 'small', size: sizes.small, index: 2 })}
      </View>
    </View>
  );
}

function rowProducts(row: FeedRow): Product[] {
  if (row.type === 'full') return [row.product];
  if (row.type === 'pair') return row.products;
  return [row.large, ...row.small];
}

interface HomeFeedRowProps {
  row: FeedRow;
  onProductPress: (product: Product) => void;
}

/** A new page rebuilds every row object, so rows are compared by what they show. */
function sameRow(a: HomeFeedRowProps, b: HomeFeedRowProps) {
  const before = rowProducts(a.row);
  const after = rowProducts(b.row);
  return (
    a.onProductPress === b.onProductPress &&
    a.row.type === b.row.type &&
    a.row.key === b.row.key &&
    before.every((product, i) => product === after[i])
  );
}

export const HomeFeedRow = memo(function HomeFeedRow({ row, onProductPress }: HomeFeedRowProps) {
  const products = rowProducts(row);
  return (
    <RowFrame
      type={row.type}
      largeSide={row.type === 'group' ? row.largeSide : undefined}
      tile={({ variant, size, stretch, index }) => (
        <HomeFeedTile
          key={index}
          product={products[index]}
          variant={variant}
          width={size.width}
          height={size.height}
          stretch={stretch}
          onPress={onProductPress}
        />
      )}
    />
  );
}, sameRow);

export const HomeFeedRowSkeleton = memo(function HomeFeedRowSkeleton({
  type,
  largeSide,
}: {
  type: FeedRow['type'];
  largeSide?: 'left' | 'right';
}) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const opacity = useRef(new Animated.Value(0.35)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.65, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.35, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  const bg = { backgroundColor: colors.border };
  // Each bar sits in a slot as tall as the text line it stands for.
  const line = (lineHeight: number, width: '40%' | '60%' | '80%') => (
    <View style={[styles.line, { height: lineHeight * fontScale }]}>
      <View style={[styles.bar, bg, { width }]} />
    </View>
  );

  return (
    <Animated.View testID="home-row-skeleton" style={{ opacity }}>
      <RowFrame
        type={type}
        largeSide={largeSide}
        tile={({ variant, size, stretch, index }) => (
          <View key={index} style={[{ width: size.width }, stretch && styles.grow]}>
            <View style={[styles.photo, bg, stretch ? [styles.grow, { minHeight: size.height }] : { height: size.height }]} />
            <View style={styles.text}>
              {variant === 'large' ? line(18, '40%') : null}
              {line(variant === 'large' ? 20 : 18, '80%')}
              {line(variant === 'large' ? 20 : 18, '60%')}
            </View>
          </View>
        )}
      />
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'stretch', gap: FEED.columnGap, marginBottom: FEED.groupGap },
  mirrored: { flexDirection: 'row-reverse' },
  smallColumn: { justifyContent: 'space-between', gap: FEED.smallGap },
  grow: { flexGrow: 1 },
  photo: { borderRadius: FEED.radius },
  text: { marginTop: FEED.textTopGap },
  line: { justifyContent: 'center' },
  bar: { height: 10, borderRadius: 4 },
});
