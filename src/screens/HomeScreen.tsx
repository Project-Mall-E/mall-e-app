// src/screens/HomeScreen.tsx
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { View, StyleSheet, Animated, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import ProductGrid from '../components/ProductGrid';
import Logo from '../components/Logo';
import EmptyState from '../components/EmptyState';
import HomeFilterChips from '../components/HomeFilterChips';
import SearchFilterBar from '../components/SearchFilterBar';
import SearchBar from '../components/SearchBar';
import { useSupabaseProductSearch } from '../hooks/useSupabaseProductSearch';
import { useProfileFilters } from '../hooks/useProfileFilters';
import { useUser } from '../context/UserContext';
import { useTheme } from '../context/ThemeContext';
import { EMPTY_FILTERS, hasActiveFilters } from '../utils/searchFilters';
import { describeFilters } from '../utils/filterChips';
import { RootStackParamList, Product } from '../types';
import { HEADER_TOP_PAD, HEADER_TITLE_ROW_HEIGHT } from '../navigation/ScreenHeader';
import {
  CHIPS_ROW_HEIGHT,
  COLLAPSE_RANGE,
  HEADER_COLLAPSED_HEIGHT,
  HEADER_FULL_HEIGHT,
  HEADER_SIDE_PAD,
  LOGO_MARK_HEIGHT,
  LOGO_MARK_WIDTH,
  MARK_GAP,
  SEARCH_TOP_COLLAPSED,
  SEARCH_TOP_FULL,
} from './homeHeaderMotion';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

const SEARCH_FILTER_GAP = 8;
const SEARCH_ROW_HEIGHT = 48;

const HomeScreen = () => {
  const navigation = useNavigation<NavigationProp>();
  const { subscribedStores } = useUser();
  const { colors } = useTheme();
  const { filters, isModified, setFilters, reset } = useProfileFilters();
  const [panelOpen, setPanelOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const scrollY = useRef(new Animated.Value(0)).current;

  const queryActive = searchQuery.trim() !== '';
  const followsNoStores = subscribedStores.length === 0;
  // Following no stores and not picking one on Home keeps the "Follow a store" screen, with no search.
  const showFollowPrompt = followsNoStores && filters.stores.length === 0 && !queryActive;

  const {
    data: products,
    loading,
    refreshing,
    refresh,
    retry,
    loadMore,
    loadingMore,
    error,
    facets,
  } = useSupabaseProductSearch(searchQuery, filters, { browseAll: true, spread: true, enabled: !showFollowPrompt });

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
      chipsTop: between(SEARCH_TOP_FULL + SEARCH_ROW_HEIGHT, SEARCH_TOP_COLLAPSED + SEARCH_ROW_HEIGHT),
      searchLeft: between(HEADER_SIDE_PAD, HEADER_SIDE_PAD + LOGO_MARK_WIDTH + MARK_GAP),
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

  const goToSearch = useCallback(() => {
    navigation.navigate('Stores');
  }, [navigation]);

  const filtersText = describeFilters(filters);

  const emptyComponent = showFollowPrompt ? (
    <EmptyState
      icon="storefront-outline"
      title="Follow a store to fill your Home"
      hint="Home shows products from the stores you follow. Browse all stores to find some."
      actionLabel="Discover stores"
      onAction={goToSearch}
    />
  ) : error ? (
    <EmptyState
      icon="cloud-offline-outline"
      title="Could not load your Home"
      hint="Check your connection and try again."
      actionLabel="Retry"
      onAction={retry}
    />
  ) : queryActive ? (
    <EmptyState
      icon="search-outline"
      title={`No products match "${searchQuery.trim()}"`}
      hint={filtersText ? `Searching within ${filtersText}. Check the spelling or clear the filters.` : 'Check the spelling or try a different word.'}
      actionLabel={hasActiveFilters(filters) ? 'Clear filters' : 'Clear search'}
      onAction={hasActiveFilters(filters) ? () => setFilters(EMPTY_FILTERS) : () => setSearchQuery('')}
    />
  ) : hasActiveFilters(filters) ? (
    <EmptyState
      icon="funnel-outline"
      title={`No products match ${filtersText}`}
      hint="Try removing a filter."
      actionLabel="Clear filters"
      onAction={() => setFilters(EMPTY_FILTERS)}
    />
  ) : undefined;

  const handleTagPress = useCallback((tag: string) => setSearchQuery(tag), [setSearchQuery]);
  const togglePanel = useCallback(() => setPanelOpen(o => !o), []);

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
        <Logo variant="wordmark" height={28} />
      </Animated.View>

      <Animated.View
        testID="home-header-mark"
        pointerEvents="none"
        style={[
          styles.markSlot,
          { opacity: headerMotion.markOpacity, transform: [{ translateX: headerMotion.markTranslateX }] },
        ]}
      >
        <Logo variant="mark" height={LOGO_MARK_HEIGHT} />
      </Animated.View>

      <Animated.View
        style={[
          styles.searchRow,
          { top: headerMotion.searchTop, left: headerMotion.searchLeft },
        ]}
      >
        <SearchBar value={searchQuery} onChangeText={setSearchQuery} placeholder="Search your stores" />

      </Animated.View>

      <Animated.View style={[styles.chipsRow, { top: headerMotion.chipsTop }]}>
        <HomeFilterChips
          filters={filters}
          modified={isModified}
          panelOpen={panelOpen}
          onChange={setFilters}
          onReset={reset}
          onTogglePanel={togglePanel}
        />
      </Animated.View>
    </Animated.View>
  );

  return (
    // The safe area takes the header color, so the status bar strip and the header look as one.
    <SafeAreaView testID="home-safe-area" style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
      <View testID="home-content" style={[styles.content, { backgroundColor: colors.surface }]}>
      <ProductGrid
        layout="feed"
        loading={loading}
        refreshing={refreshing}
        onRefresh={refresh}
        products={products}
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

      {panelOpen ? (
        <Animated.View
          testID="home-filter-panel"
          style={[styles.panel, { top: headerMotion.height, backgroundColor: colors.background }]}
        >
          <SearchFilterBar filters={filters} facets={facets} onChange={setFilters} hideChips />
        </Animated.View>
      ) : null}
      </View>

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
    top: SEARCH_TOP_COLLAPSED + (SEARCH_ROW_HEIGHT - LOGO_MARK_HEIGHT) / 2,
  },
  searchRow: {
    position: 'absolute',
    right: HEADER_SIDE_PAD,
    flexDirection: 'row',
    alignItems: 'center',
    height: SEARCH_ROW_HEIGHT,
    gap: SEARCH_FILTER_GAP,
  },
  chipsRow: { position: 'absolute', left: 0, right: 0, height: CHIPS_ROW_HEIGHT },
  panel: { position: 'absolute', left: 0, right: 0, paddingTop: 4 },
});

export default HomeScreen;