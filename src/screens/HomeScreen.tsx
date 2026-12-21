// src/screens/HomeScreen.tsx
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, Pressable, Animated, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import ProductGrid from '../components/ProductGrid';
import Logo from '../components/Logo';
import EmptyState from '../components/EmptyState';
import FilterModal from '../components/FilterModal';
import SearchBar from '../components/SearchBar';
import { useProducts } from '../hooks/useProducts';
import { useUser } from '../context/UserContext';
import { useTheme } from '../context/ThemeContext';
import { RootStackParamList, Product } from '../types';
import { HEADER_TOP_PAD, HEADER_TITLE_ROW_HEIGHT } from '../navigation/ScreenHeader';
import {
  COLLAPSE_RANGE,
  HEADER_COLLAPSED_HEIGHT,
  HEADER_FULL_HEIGHT,
  HEADER_SIDE_PAD,
  LOGO_MARK_SIZE,
  MARK_GAP,
  SEARCH_TOP_COLLAPSED,
  SEARCH_TOP_FULL,
} from './homeHeaderMotion';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

const SEARCH_FILTER_GAP = 8;
const FILTER_BUTTON_SIZE = 48;

const HomeScreen = () => {
  const navigation = useNavigation<NavigationProp>();
  const { subscribedStores } = useUser();
  const { searchProducts, loading, refreshing, refreshProducts, products, loadMore, loadingMore } = useProducts();
  const { colors } = useTheme();
  const [showFilter, setShowFilter] = useState(false);
  const [selectedStores, setSelectedStores] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const scrollY = useRef(new Animated.Value(0)).current;

  const queryActive = searchQuery.trim() !== '';

  const range = [0, COLLAPSE_RANGE];
  const headerMotion = useMemo(() => {
    const between = (from: number, to: number) =>
      scrollY.interpolate({ inputRange: range, outputRange: [from, to], extrapolate: 'clamp' });
    return {
      height: between(HEADER_FULL_HEIGHT, HEADER_COLLAPSED_HEIGHT),
      wordmarkOpacity: scrollY.interpolate({
        inputRange: [0, COLLAPSE_RANGE * 0.5],
        outputRange: [1, 0],
        extrapolate: 'clamp',
      }),
      markOpacity: scrollY.interpolate({
        inputRange: [COLLAPSE_RANGE * 0.5, COLLAPSE_RANGE],
        outputRange: [0, 1],
        extrapolate: 'clamp',
      }),
      markTranslateX: between(-12, 0),
      searchTop: between(SEARCH_TOP_FULL, SEARCH_TOP_COLLAPSED),
      searchLeft: between(HEADER_SIDE_PAD, HEADER_SIDE_PAD + LOGO_MARK_SIZE + MARK_GAP),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scrollY]);

  // The header's height and the search bar's width cannot use the native driver,
  // so the scroll event drives the JS thread. The header is small, so this stays smooth.
  const onScroll = useMemo(
    () =>
      Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
        useNativeDriver: false,
      }),
    [scrollY]
  );

  const displayProducts = useMemo(() => {
    let list = products.filter(p => subscribedStores.includes(p.store));
    if (selectedStores.length > 0) {
      list = list.filter(p => selectedStores.includes(p.store));
    }
    if (queryActive) {
      const allowed = new Set(list);
      list = searchProducts(searchQuery.trim()).filter(p => allowed.has(p));
    }
    return list;
  }, [products, subscribedStores, selectedStores, searchQuery, queryActive, searchProducts]);

  const followsNoStores = subscribedStores.length === 0;

  const goToSearch = useCallback(() => {
    navigation.navigate('Stores');
  }, [navigation]);

  const emptyComponent = followsNoStores ? (
    <EmptyState
      icon="storefront-outline"
      title="Follow a store to fill your Home"
      hint="Home shows products from the stores you follow. Browse all stores to find some."
      actionLabel="Discover stores"
      onAction={goToSearch}
    />
  ) : queryActive ? (
    <EmptyState
      icon="search-outline"
      title={`No products match "${searchQuery.trim()}"`}
      hint="Check the spelling or try a different word."
      actionLabel="Clear search"
      onAction={() => setSearchQuery('')}
    />
  ) : undefined;

  const handleTagPress = useCallback((tag: string) => setSearchQuery(tag), [setSearchQuery]);

  const handleProductPress = useCallback((product: Product) => {
    navigation.navigate('ProductDetail', { product });
  }, [navigation]);

  // Takes the header's place at the top of the list so the first rows start below it.
  const listHeaderSpacer = <View style={{ height: HEADER_FULL_HEIGHT }} />;

  const stickyHeader = (
    <Animated.View
      testID="home-sticky-header"
      style={[
        styles.stickyHeader,
        { backgroundColor: colors.background, borderBottomColor: colors.border, height: headerMotion.height },
      ]}
    >
      <Animated.View
        pointerEvents="none"
        style={[styles.wordmarkRow, { opacity: headerMotion.wordmarkOpacity }]}
      >
        <Logo variant="wordmark" beta height={32} />
      </Animated.View>

      <Animated.View
        testID="home-header-mark"
        pointerEvents="none"
        style={[
          styles.markSlot,
          { opacity: headerMotion.markOpacity, transform: [{ translateX: headerMotion.markTranslateX }] },
        ]}
      >
        <Logo variant="mark" height={LOGO_MARK_SIZE} />
      </Animated.View>

      <Animated.View
        style={[
          styles.searchRow,
          { top: headerMotion.searchTop, left: headerMotion.searchLeft },
        ]}
      >
        <SearchBar value={searchQuery} onChangeText={setSearchQuery} placeholder="Search your stores" />

        <Pressable
          style={[
            styles.filterButton,
            { backgroundColor: colors.surface },
            selectedStores.length > 0 && { backgroundColor: colors.tabActive },
          ]}
          onPress={() => setShowFilter(true)}
          hitSlop={8}
        >
          <Ionicons
            name="filter"
            size={24}
            color={selectedStores.length > 0 ? colors.inverseText : colors.text}
          />
          {selectedStores.length > 0 ? (
            <View style={[styles.filterBadge, { backgroundColor: colors.error, borderColor: colors.background }]}>
              <Text style={[styles.filterBadgeText, { color: colors.inverseText }]}>
                {selectedStores.length}
              </Text>
            </View>
          ) : null}
        </Pressable>
      </Animated.View>
    </Animated.View>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.surface }]} edges={['top']}>
      <View style={styles.content}>
      <ProductGrid
        layout="feed"
        loading={loading}
        refreshing={refreshing}
        onRefresh={refreshProducts}
        products={displayProducts}
        onProductPress={handleProductPress}
        onTagPress={handleTagPress}
        emptyComponent={emptyComponent}
        listHeaderComponent={listHeaderSpacer}
        onScroll={onScroll}
        refreshOffset={HEADER_FULL_HEIGHT}
        onEndReached={loadMore}
        listFooterComponent={
          loadingMore ? <ActivityIndicator style={styles.pageSpinner} color={colors.tabActive} accessibilityLabel="Loading more" /> : null
        }
      />

      {stickyHeader}
      </View>

      <FilterModal
        visible={showFilter}
        onClose={() => setShowFilter(false)}
        selectedStores={selectedStores}
        onStoresChange={setSelectedStores}
        showSubscribedOnly={true}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { flex: 1 },
  pageSpinner: { paddingVertical: 16 },
  stickyHeader: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    overflow: 'hidden',
    borderBottomWidth: 1,
  },
  wordmarkRow: {
    position: 'absolute',
    top: HEADER_TOP_PAD,
    left: HEADER_SIDE_PAD,
    right: HEADER_SIDE_PAD,
    height: HEADER_TITLE_ROW_HEIGHT,
    justifyContent: 'center',
  },
  markSlot: {
    position: 'absolute',
    left: HEADER_SIDE_PAD,
    top: SEARCH_TOP_COLLAPSED + (FILTER_BUTTON_SIZE - LOGO_MARK_SIZE) / 2,
  },
  searchRow: {
    position: 'absolute',
    right: HEADER_SIDE_PAD,
    flexDirection: 'row',
    alignItems: 'center',
    height: FILTER_BUTTON_SIZE,
    gap: SEARCH_FILTER_GAP,
  },
  filterButton: {
    width: FILTER_BUTTON_SIZE,
    height: FILTER_BUTTON_SIZE,
    borderRadius: FILTER_BUTTON_SIZE / 2,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  filterBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    width: 18,
    height: 18,
    borderRadius: 9,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
  },
  filterBadgeText: { fontSize: 10, fontWeight: '700' },
});

export default HomeScreen;