// src/components/ProductFeed.tsx - TikTok-style snap scrolling
import React, { memo, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  View,
  StyleSheet,
  Pressable,
  FlatList,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ListViewToken,
  RefreshControl,
  ListRenderItemInfo,
} from 'react-native';
import { Text } from './AppText';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Product } from '../types';
import { useTheme } from '../context/ThemeContext';
import { useIsFavorite, useUserActions } from '../context/UserContext';
import StoreFollowButton from './StoreFollowButton';
import ProductPrice from './ProductPrice';
import HeartButton from './HeartButton';
import ProductPhoto from './ProductPhoto';
import { FEED } from './feedLayout';
import { formatTagLabel, tagSearch } from '../utils/searchFilters';
import { productPhotos } from '../utils/productImage';
import { pageReached } from '../utils/galleryReach';

export const SWIPE_HINT_KEY = 'explore_swipe_hint_seen';

interface ProductFeedProps {
  products: Product[];
  onProductPress: (product: Product) => void;
  onTagPress: (tag: string) => void;
  onRefresh?: () => void;
  refreshing?: boolean;
  /** Called a few pages before the last product. */
  onEndReached?: () => void;
  /** A page of its own after the last product. */
  lastPage?: React.ReactElement | null;
}

const ProductTagPill = memo(function ProductTagPill({
  tag,
  onTagPress,
}: {
  tag: string;
  onTagPress: (tag: string) => void;
}) {
  const handlePress = useCallback(() => {
    onTagPress(tag);
  }, [tag, onTagPress]);

  // A tag that search cannot show is only a label, so it does not look like a button.
  if (!tagSearch(tag)) {
    return <Text style={[styles.tagText, styles.tagLabel]}>#{formatTagLabel(tag)}</Text>;
  }

  return (
    <Pressable style={styles.tag} onPress={handlePress} accessibilityRole="button">
      <Text style={styles.tagText}>#{formatTagLabel(tag)}</Text>
    </Pressable>
  );
});

/**
 * Which product is on the screen. It is kept outside React state so that a swipe
 * redraws only the card that leaves and the card that arrives, not the whole feed.
 */
function createOnScreenStore() {
  let link: string | null = null;
  const listeners = new Set<() => void>();
  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    set: (next: string) => {
      if (next === link) return;
      link = next;
      listeners.forEach(listener => listener());
    },
    // Before the list reports what it shows, the first product is on the screen.
    isOnScreen: (itemLink: string, index: number) => (link === null ? index === 0 : link === itemLink),
  };
}

const ProductCard = memo(function ProductCard({
  item, index, onScreenStore, slideWidth, slideHeight, bottomInset, onProductPress, onTagPress,
}: {
  item: Product;
  index: number;
  onScreenStore: ReturnType<typeof createOnScreenStore>;
  slideWidth: number;
  slideHeight: number;
  bottomInset: number;
  onProductPress: (product: Product) => void;
  onTagPress: (tag: string) => void;
}) {
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [reached, setReached] = useState(0);
  const onScreen = useSyncExternalStore(
    onScreenStore.subscribe,
    () => onScreenStore.isOnScreen(item.item_link, index),
  );
  // The product on the screen also loads the photo after the one the user is at.
  const lastToLoad = onScreen ? reached + 1 : reached;
  const images = productPhotos(item);
  const { toggleFavorite } = useUserActions();
  const favorite = useIsFavorite(item.item_link);
  const onHeartPress = useCallback(() => toggleFavorite(item), [item, toggleFavorite]);

  const handleImageScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const offsetX = event.nativeEvent.contentOffset.x;
    const maxIndex = Math.max(images.length - 1, 0);
    const nextIndex = Math.max(0, Math.min(Math.round(offsetX / slideWidth), maxIndex));
    setActiveImageIndex(prev => (prev === nextIndex ? prev : nextIndex));
  }, [images.length, slideWidth]);

  const handleImageReach = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const page = pageReached(event.nativeEvent.contentOffset.x, slideWidth);
    setReached(prev => Math.max(prev, page));
  }, [slideWidth]);

  const pageStyle = useMemo(
    () => ({ width: slideWidth, height: slideHeight }),
    [slideWidth, slideHeight],
  );

  const slideDimsStyle = useMemo(
    () => ({ width: slideWidth, height: slideHeight }),
    [slideWidth, slideHeight],
  );

  const productInfoStyle = useMemo(
    () => [styles.productInfo, { paddingBottom: bottomInset }],
    [bottomInset],
  );

  const onImagePress = useCallback(() => {
    onProductPress(item);
  }, [item, onProductPress]);

  // The photo covers the whole page. A tall page cuts the sides off a 2:3 photo, so
  // the width to ask for follows from the height.
  const photoWidth = Math.max(slideWidth, (slideHeight * 2) / 3);

  const renderImagePage = useCallback(
    ({ item: imageUrl, index: page }: ListRenderItemInfo<string>) => (
      <Pressable style={pageStyle} onPress={onImagePress}>
        {page <= lastToLoad ? (
          <ProductPhoto
            link={imageUrl}
            width={photoWidth}
            style={styles.productImage}
            contentFit="cover"
          />
        ) : null}
      </Pressable>
    ),
    [pageStyle, photoWidth, onImagePress, lastToLoad],
  );

  return (
    <View style={[styles.slide, slideDimsStyle]}>
      <View style={styles.imageContainer}>
        <FlatList
          testID="explore-gallery"
          data={images}
          horizontal
          nestedScrollEnabled
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          keyExtractor={(imageUrl, index) => `${imageUrl}-${index}`}
          onMomentumScrollEnd={handleImageScroll}
          onScroll={handleImageReach}
          scrollEventThrottle={16}
          initialNumToRender={2}
          maxToRenderPerBatch={1}
          windowSize={3}
          getItemLayout={(_, index) => ({
            length: slideWidth,
            offset: slideWidth * index,
            index,
          })}
          renderItem={renderImagePage}
        />
        <LinearGradient
          pointerEvents="none"
          colors={['transparent', 'rgba(0,0,0,0.4)', 'rgba(0,0,0,0.88)']}
          style={styles.gradient}
        />
        <Pressable style={productInfoStyle} onPress={onImagePress}>
          <StoreFollowButton store={item.store} color="#FFF" />
          <Text style={styles.productName} numberOfLines={2}>{item.item_name}</Text>
          <ProductPrice
            product={item}
            color="#FFF"
            secondaryColor="rgba(255,255,255,0.8)"
            style={styles.productPriceLine}
          />
          {item.tags && item.tags.length > 0 ? (
            <View style={styles.tagsContainer}>
              {item.tags.slice(0, 3).map((tag, idx) => (
                <ProductTagPill
                  key={`${item.item_link}-tag-${idx}`}
                  tag={tag}
                  onTagPress={onTagPress}
                />
              ))}
            </View>
          ) : null}
          {images.length > 1 ? (
            <View style={styles.pagination}>
              <Ionicons name="images-outline" size={14} color="#FFF" />
              <Text style={styles.paginationText}>
                {activeImageIndex + 1} / {images.length} photos
              </Text>
            </View>
          ) : null}
        </Pressable>
        <View style={[styles.heart, { bottom: bottomInset }]}>
          <HeartButton favorite={favorite} onPress={onHeartPress} onPhoto />
        </View>
      </View>
    </View>
  );
});

const ProductFeed: React.FC<ProductFeedProps> = ({
  products,
  onProductPress,
  onTagPress,
  onRefresh,
  refreshing,
  onEndReached,
  lastPage,
}) => {
  const { dark, colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [viewport, setViewport] = useState<{ width: number; height: number } | null>(null);

  const slideW = viewport?.width ?? 0;
  const slideH = viewport?.height ?? 0;
  /** Keep tags above home indicator / gesture area without a layout-level safe-area strip (avoids black gap above tab bar). */
  const bottomInset = 20 + insets.bottom;

  const flatListRef = useRef<FlatList>(null);
  const [onScreenStore] = useState(createOnScreenStore);
  const [showHint, setShowHint] = useState(false);
  const hintDismissed = useRef(false);

  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(SWIPE_HINT_KEY)
      .then(seen => { if (alive && !seen && !hintDismissed.current) setShowHint(true); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  const dismissHint = useCallback(() => {
    hintDismissed.current = true;
    setShowHint(false);
    AsyncStorage.setItem(SWIPE_HINT_KEY, '1').catch(() => {});
  }, []);

  const onViewableItemsChanged = useRef(({ viewableItems }: { viewableItems: ListViewToken[] }) => {
    if (viewableItems.length > 0) onScreenStore.set((viewableItems[0].item as Product).item_link);
  }).current;

  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 50 }).current;

  const onLayoutContainer = useCallback((e: { nativeEvent: { layout: { width: number; height: number } } }) => {
    const { width, height } = e.nativeEvent.layout;
    if (width > 0 && height > 0) {
      setViewport(prev => (prev?.width === width && prev?.height === height ? prev : { width, height }));
    }
  }, []);

  const renderProduct = useCallback(
    ({ item, index }: ListRenderItemInfo<Product>) => (
      <ProductCard
        item={item}
        index={index}
        onScreenStore={onScreenStore}
        slideWidth={slideW}
        slideHeight={slideH}
        bottomInset={bottomInset}
        onProductPress={onProductPress}
        onTagPress={onTagPress}
      />
    ),
    [onScreenStore, slideW, slideH, bottomInset, onProductPress, onTagPress],
  );

  const keyExtractor = useCallback((item: Product) => item.item_link, []);

  const refreshTint = dark ? colors.inverseText : colors.text;
  const refreshControl = useMemo(() => {
    if (!onRefresh || refreshing === undefined) return undefined;
    return (
      <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={refreshTint} />
    );
  }, [onRefresh, refreshing, refreshTint]);

  return (
    <View
      testID="explore-feed-container"
      style={[styles.container, { backgroundColor: colors.background }]}
      onLayout={onLayoutContainer}
    >
      {/* A card asks for a photo as wide as its page, so wait for the measured page
          size. A guess from the window size would load each first photo twice. */}
      {viewport ? (
        <FlatList
          ref={flatListRef}
          testID="explore-feed"
          data={products}
          renderItem={renderProduct}
          keyExtractor={keyExtractor}
          pagingEnabled
          showsVerticalScrollIndicator={false}
          snapToInterval={slideH}
          snapToAlignment="start"
          decelerationRate="fast"
          onViewableItemsChanged={onViewableItemsChanged}
          viewabilityConfig={viewabilityConfig}
          removeClippedSubviews={true}
          initialNumToRender={2}
          maxToRenderPerBatch={3}
          windowSize={3}
          getItemLayout={(_, index) => ({
            length: slideH,
            offset: slideH * index,
            index,
          })}
          refreshControl={refreshControl}
          onEndReached={onEndReached}
          onEndReachedThreshold={3}
          ListFooterComponent={
            lastPage ? <View style={[styles.lastPage, { height: slideH }]}>{lastPage}</View> : undefined
          }
          onScrollBeginDrag={dismissHint}
        />
      ) : null}
      {/* Keeps the light status bar icons readable on a light photo. It sits over the
          list, not in each card, so it stays put while the cards scroll. */}
      {products.length > 0 ? (
        <LinearGradient
          testID="feed-status-bar-shade"
          pointerEvents="none"
          colors={['rgba(0,0,0,0.7)', 'rgba(0,0,0,0.55)', 'transparent']}
          style={[styles.topGradient, { height: insets.top * 2 }]}
        />
      ) : null}
      {showHint && products.length > 1 ? (
        <Pressable
          style={[styles.hint, { bottom: bottomInset + 96 }]}
          onPress={dismissHint}
          accessibilityLabel="Dismiss swipe hint"
        >
          <Ionicons name="chevron-up" size={18} color="#FFF" />
          <Text style={styles.hintText}>Swipe up for the next product</Text>
        </Pressable>
      ) : null}
    </View>
  );
};

// Lifts white text off a light photo where the shade behind it is still thin.
const TEXT_SHADOW = {
  textShadowColor: 'rgba(0,0,0,0.6)',
  textShadowOffset: { width: 0, height: 1 },
  textShadowRadius: 3,
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  slide: { position: 'relative' },
  lastPage: { justifyContent: 'center' },
  imageContainer: { flex: 1, position: 'relative' },
  productImage: { width: '100%', height: '100%' },
  gradient: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '70%' },
  topGradient: { position: 'absolute', left: 0, right: 0, top: 0 },
  pagination: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    marginTop: 12,
    backgroundColor: 'rgba(0,0,0,0.25)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
    borderCurve: 'continuous',
  },
  paginationText: { color: '#FFF', fontSize: 12, fontWeight: '600' },
  // The button's 30 pt circle sits inside a 44 pt touch area; this puts the circle on the side margin.
  heart: { position: 'absolute', right: FEED.sidePad - 7, width: 44, height: 44 },
  hint: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.7)',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 20,
  },
  hintText: { color: '#FFF', fontSize: 14, fontWeight: '600' },
  productInfo: { position: 'absolute', bottom: 0, left: 0, right: 64, paddingLeft: FEED.sidePad },
  productName: { fontSize: 15, lineHeight: 20, color: '#FFF', ...TEXT_SHADOW },
  productPriceLine: { marginBottom: 12 },
  tagsContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tag: { backgroundColor: 'rgba(255,255,255,0.2)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16 },
  tagText: { fontSize: 13, fontWeight: '600', color: '#FFF' },
  tagLabel: { paddingVertical: 6, ...TEXT_SHADOW },
});

export default ProductFeed;
