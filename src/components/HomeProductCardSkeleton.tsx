import React, { memo, useEffect, useRef } from 'react';
import { View, StyleSheet, Animated } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { FEED_CARD } from './productCardLayout';

/** Loading placeholder with the same shape as HomeProductCard. */
const HomeProductCardSkeleton = memo(function HomeProductCardSkeleton() {
  const { colors } = useTheme();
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

  return (
    <View style={styles.card} testID="home-card-skeleton">
      <Animated.View style={{ opacity }}>
        <View style={styles.header}>
          <View style={[styles.storeLine, bg]} />
        </View>
        <View style={[styles.image, bg]} />
        <View style={styles.actionRow}>
          <View style={[styles.heart, bg]} />
          <View style={[styles.price, bg]} />
        </View>
        <View style={styles.textBlock}>
          <View style={[styles.name, bg]} />
        </View>
        <View style={[styles.textBlock, styles.tagsRow]}>
          <View style={[styles.tagPill, bg]} />
          <View style={[styles.tagPill, bg]} />
        </View>
      </Animated.View>
    </View>
  );
});

const styles = StyleSheet.create({
  card: { width: '100%', marginBottom: FEED_CARD.cardMarginBottom },
  header: {
    height: FEED_CARD.headerHeight,
    paddingHorizontal: FEED_CARD.headerPaddingHorizontal,
    justifyContent: 'center',
  },
  storeLine: { height: 16, width: '35%', borderRadius: 4 },
  image: { width: '100%', aspectRatio: FEED_CARD.imageAspectRatio },
  actionRow: {
    height: FEED_CARD.actionRowHeight,
    paddingHorizontal: FEED_CARD.textPaddingHorizontal,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heart: { height: 24, width: 28, borderRadius: 12 },
  price: { height: 20, width: 70, borderRadius: 4 },
  textBlock: { paddingHorizontal: FEED_CARD.textPaddingHorizontal },
  name: { height: FEED_CARD.nameLineHeight * FEED_CARD.nameMaxLines, width: '100%', borderRadius: 4 },
  tagsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: FEED_CARD.tagsRowHeight,
    marginTop: 6,
  },
  tagPill: { height: 24, width: 64, borderRadius: 999 },
});

export default HomeProductCardSkeleton;
