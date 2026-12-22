import React, { memo, useEffect, useRef } from 'react';
import { View, StyleSheet, Animated } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { FEED } from './feedLayout';
import { ProductTileTextSkeleton } from './ProductTileText';

export const ProductCardSkeleton = memo(function ProductCardSkeleton() {
  const { colors } = useTheme();
  const opacity = useRef(new Animated.Value(0.35)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, {
          toValue: 0.65,
          duration: 700,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 0.35,
          duration: 700,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);

  return (
    <View style={styles.card} testID="product-card-skeleton">
      <Animated.View style={{ opacity }}>
        <View style={[styles.photo, { backgroundColor: colors.border }]} />
        <ProductTileTextSkeleton size="large" />
      </Animated.View>
    </View>
  );
});

const styles = StyleSheet.create({
  card: { width: '100%', marginBottom: FEED.groupGap },
  photo: { width: '100%', aspectRatio: 4 / 5, borderRadius: FEED.radius },
});

export default ProductCardSkeleton;
