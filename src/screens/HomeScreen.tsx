// src/screens/HomeScreen.tsx
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  StyleSheet,
  Animated,
  ActivityIndicator,
  Pressable,
  BackHandler,
  NativeScrollEvent,
  NativeSyntheticEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import HomeFeed from '../components/HomeFeed';
import Logo, { logoWidth } from '../components/Logo';
import EmptyState from '../components/EmptyState';
import NextPageError from '../components/NextPageError';
import HomeFilterChips from '../components/HomeFilterChips';
import HomeTabs from '../components/HomeTabs';
import SearchFilterBar, { FilterGroup } from '../components/SearchFilterBar';
import SearchBar from '../components/SearchBar';
import { useSupabaseProductSearch } from '../hooks/useSupabaseProductSearch';
import { useProfileFilters, filtersKey } from '../hooks/useProfileFilters';
import { useIsSignedOut, useSubscribedStores } from '../context/UserContext';
import Invitation from '../components/Invitation';
import { useTheme } from '../context/ThemeContext';
import { EMPTY_FILTERS, SearchFilters } from '../utils/searchFilters';
import { describeFilters, describeSizes } from '../utils/filterChips';
import SizeNotice from '../components/SizeNotice';
import { FEED } from '../components/feedLayout';
import FewMatchesNotice from '../components/FewMatchesNotice';
import { fewMatches, usesSavedSizes } from '../utils/fewMatches';
import SizePrompt from '../components/SizePrompt';
import { hasSizeFilter, withoutSizes } from '../utils/sizeFilters';
import { HomeTab, onlyFollowedStores, searchPlaceholder, tabFilters, NEW_IN_POOL } from '../utils/homeTabs';
import { RootStackParamList, Product } from '../types';
import {
  collapseProgress,
  headerHeights,
  COLLAPSE_RANGE,
  HEADER_BORDER_WIDTH,
  HEADER_ROW_HEIGHT,
  HEADER_SIDE_PAD,
  ICON_SIZE,
  ICON_TOUCH_SIZE,
  WORDMARK_WIDTH,
} from './homeHeaderMotion';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

const WORDMARK_HEIGHT = WORDMARK_WIDTH / logoWidth('wordmark', 1);
/** Pulls the icon buttons out so that the icons, not their touch areas, sit on the side margin. */
const ICON_EDGE_PAD = HEADER_SIDE_PAD - (ICON_TOUCH_SIZE - ICON_SIZE) / 2;

const homeInvitation = (
  <Invitation
    place="home"
    text="Follow your favorite stores to make this feed yours."
    action={{ kind: 'join' }}
    style={{ marginBottom: FEED.groupGap }}
  />
);

const HomeScreen = () => {
  const navigation = useNavigation<NavigationProp>();
  const subscribedStores = useSubscribedStores();
  const signedOut = useIsSignedOut();
  const { colors } = useTheme();
  const [tab, setTab] = useState<HomeTab>('new');
  const toBase = useCallback((profile: SearchFilters) => tabFilters(tab, profile), [tab]);
  const { filters, defaults, isModified, setFilters, reset } = useProfileFilters(toBase);
  const [panelOpen, setPanelOpen] = useState(false);
  const [openGroup, setOpenGroup] = useState<FilterGroup | null>(null);
  const [panelHeight, setPanelHeight] = useState(0);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [collapsed, setCollapsed] = useState(false);
  const scrollY = useRef(new Animated.Value(0)).current;

  const queryActive = searchQuery.trim() !== '';
  // "Your shops" has nothing to show until a store is followed or picked in the filter panel.
  const showFollowPrompt = tab === 'shops' && subscribedStores.length === 0 && filters.stores.length === 0;
  const {
    data: products,
    loading,
    refreshing,
    refresh,
    retry,
    loadMore,
    loadingMore,
    hasMore,
    moreFailed,
    retryMore,
    error,
    facets,
    facetsLoading,
    facetsError,
    retryFacets,
  } = useSupabaseProductSearch(searchQuery, filters, {
    browseAll: true,
    mixStores: true,
    recentPool: tab === 'new' ? NEW_IN_POOL : undefined,
    enabled: !showFollowPrompt,
    withCounts: panelOpen,
  });

  // "New in" starts with the followed stores. That is not a change, but the filter must be seen and removable.
  const followedOnly = tab === 'new' && onlyFollowedStores(filters.stores, subscribedStores);
  const showDefaultStores = followedOnly && !isModified;
  const showFilterRow = isModified || showDefaultStores || filters.fit !== null;
  const { full: fullHeight, collapsed: collapsedHeight } = headerHeights(showFilterRow);
  // The header keeps its full height and slides up, because the native driver can move a view but
  // cannot resize it. The distance is the same with and without the filter row.
  const slide = collapsedHeight - fullHeight;
  const headerMotion = useMemo(
    () => ({
      translateY: scrollY.interpolate({
        inputRange: [0, COLLAPSE_RANGE],
        outputRange: [0, slide],
        extrapolate: 'clamp',
      }),
      logoRowOpacity: scrollY.interpolate({
        inputRange: [0, COLLAPSE_RANGE],
        outputRange: [1, 0],
        extrapolate: 'clamp',
      }),
    }),
    [scrollY, slide]
  );

  // A screen reader must not reach the logo row while it is out of sight. The state changes only
  // when the scroll position crosses that point.
  const collapsedRef = useRef(false);
  const showCollapsed = useCallback((next: boolean) => {
    if (collapsedRef.current === next) return;
    collapsedRef.current = next;
    setCollapsed(next);
  }, []);

  // Another tab, a new search and the follow message all put a new list at the top, so the whole
  // header shows again. Without this, a screen too short to scroll would keep the logo row hidden.
  useEffect(() => {
    scrollY.setValue(0);
    showCollapsed(false);
  }, [tab, loading, showFollowPrompt, scrollY, showCollapsed]);

  const onScroll = useMemo(
    () =>
      Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
        useNativeDriver: true,
        listener: (event: NativeSyntheticEvent<NativeScrollEvent>) =>
          showCollapsed(collapseProgress(event.nativeEvent.contentOffset.y) === 1),
      }),
    [scrollY, showCollapsed]
  );

  const goToSearch = useCallback(() => {
    navigation.navigate('Stores');
  }, [navigation]);

  const filtersText = describeFilters(filters);
  // Clearing keeps what the tab is about: the followed stores, or sale products. All stores chosen
  // on "New in" stays chosen.
  const keptStores = tab === 'new' && filters.stores.length === 0 ? [] : defaults.stores;
  const cleared: SearchFilters = { ...EMPTY_FILTERS, stores: keptStores, onSale: defaults.onSale };
  const canClear = filtersKey(filters) !== filtersKey(cleared);
  const showAllStores = followedOnly ? () => setFilters({ ...filters, stores: [] }) : undefined;
  /** The empty state's buttons: all stores comes first while only the followed stores show. */
  const emptyActions = (label?: string, action?: () => void) =>
    showAllStores
      ? { actionLabel: 'Show all stores', onAction: showAllStores, secondaryLabel: label, onSecondary: action }
      : { actionLabel: label, onAction: action };

  const showAllSizes = () => filters.fit && setFilters({ ...filters, fit: { ...filters.fit, allSizes: true } });
  const fewKnown = loading || showFollowPrompt ? null : fewMatches(filters, products);

  const emptyComponent = showFollowPrompt ? (
    <EmptyState
      icon="storefront-outline"
      title="Follow a store to fill your shops"
      hint="Your shops shows products from the stores you follow. Browse all stores to find some."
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
  ) : usesSavedSizes(filters) ? (
    <EmptyState
      icon="resize-outline"
      title={
        queryActive ? `No products match "${searchQuery.trim()}" in your sizes` : 'No products match your sizes'
      }
      hint="Show all sizes to see more."
      {...emptyActions('Show all sizes', showAllSizes)}
    />
  ) : hasSizeFilter(filters) ? (
    <EmptyState
      icon="resize-outline"
      title={
        queryActive
          ? `No products match "${searchQuery.trim()}" in ${describeSizes(filters)}`
          : `No products match ${describeSizes(filters)}`
      }
      hint="Try another size, or remove the size filter."
      {...emptyActions('Remove size filter', () => setFilters(withoutSizes(filters)))}
    />
  ) : queryActive ? (
    <EmptyState
      icon="search-outline"
      title={`No products match "${searchQuery.trim()}"`}
      hint={filtersText ? `Searching within ${filtersText}. Check the spelling or clear the filters.` : 'Check the spelling or try a different word.'}
      {...emptyActions(
        canClear ? 'Clear filters' : 'Clear search',
        canClear ? () => setFilters(cleared) : () => setSearchQuery('')
      )}
    />
  ) : filtersText ? (
    <EmptyState
      icon="funnel-outline"
      title={`No products match ${filtersText}`}
      hint={canClear || showAllStores ? 'Try removing a filter.' : 'Check again later.'}
      {...emptyActions(canClear ? 'Clear filters' : undefined, canClear ? () => setFilters(cleared) : undefined)}
    />
  ) : undefined;

  const openSearch = useCallback(() => setSearchOpen(true), []);
  const closeSearch = useCallback(() => {
    setSearchQuery('');
    setSearchOpen(false);
  }, []);
  // Each tab starts from its own filters, so changes made on the last one are dropped.
  const selectTab = useCallback(
    (next: HomeTab) => {
      if (next === tab) return;
      reset();
      setTab(next);
    },
    [tab, reset]
  );
  // A panel that opens again starts with no options showing.
  const togglePanel = useCallback(() => {
    setPanelOpen(o => !o);
    setOpenGroup(null);
  }, []);

  // Android Back closes what is open here, the top layer first, before it can leave the app.
  // Only while this screen is in front, so Back on another screen is not taken.
  useFocusEffect(
    useCallback(() => {
      if (!panelOpen && !searchOpen) return;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (openGroup !== null) setOpenGroup(null);
        else if (panelOpen) togglePanel();
        else closeSearch();
        return true;
      });
      return () => sub.remove();
    }, [panelOpen, openGroup, searchOpen, togglePanel, closeSearch]),
  );

  const handleProductPress = useCallback((product: Product) => {
    navigation.navigate('ProductDetail', { product });
  }, [navigation]);

  // Takes the place of the header, and of the filter panel while it is open, at the top of the
  // list so the first rows start below them. The panel's height is measured because it grows with
  // an option row and with the font size.
  const topCover = fullHeight + (panelOpen ? panelHeight : 0);
  const listHeaderSpacer = (
    <>
      <View testID="home-list-spacer" style={{ height: topCover }} />
      <SizePrompt />
      {showFollowPrompt ? null : <SizeNotice filters={filters} onChange={setFilters} flush />}
      <FewMatchesNotice known={fewKnown} onShowAll={showAllSizes} />
    </>
  );

  const filtersIcon = (
    <Pressable
      onPress={togglePanel}
      accessibilityRole="button"
      accessibilityLabel="Filters"
      accessibilityHint={isModified ? 'The filters are changed from your profile' : undefined}
      accessibilityState={{ expanded: panelOpen }}
      style={styles.iconButton}
    >
      <Ionicons name="options-outline" size={ICON_SIZE} color={panelOpen ? colors.tabActive : colors.text} />
      {isModified ? (
        <View testID="home-filter-dot" style={[styles.dot, { backgroundColor: colors.primary, borderColor: colors.background }]} />
      ) : null}
    </Pressable>
  );

  // The logo row is on top, so it is the first to leave past the top edge as the header slides up.
  const stickyHeader = (
    <Animated.View
      testID="home-sticky-header"
      style={[
        styles.stickyHeader,
        {
          backgroundColor: colors.background,
          borderBottomColor: colors.border,
          height: fullHeight,
          transform: [{ translateY: headerMotion.translateY }],
        },
      ]}
    >
      <Animated.View
        testID="home-logo-row"
        accessibilityElementsHidden={collapsed}
        importantForAccessibility={collapsed ? 'no-hide-descendants' : 'auto'}
        style={[styles.logoRow, { opacity: headerMotion.logoRowOpacity }]}
      >
        {searchOpen ? (
          <>
            <View style={styles.searchField}>
              <SearchBar
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder={searchPlaceholder(tab, followedOnly)}
                autoFocus
              />
            </View>
            <Pressable
              onPress={closeSearch}
              accessibilityRole="button"
              accessibilityLabel="Close search"
              style={styles.iconButton}
            >
              <Ionicons name="close" size={ICON_SIZE} color={colors.text} />
            </Pressable>
          </>
        ) : (
          <>
            <View style={styles.wordmark}>
              <Logo variant="wordmark" height={WORDMARK_HEIGHT} />
            </View>
            <Pressable
              onPress={openSearch}
              accessibilityRole="button"
              accessibilityLabel="Search"
              style={styles.iconButton}
            >
              <Ionicons name="search" size={ICON_SIZE} color={colors.text} />
            </Pressable>
          </>
        )}
        {filtersIcon}
      </Animated.View>
      <HomeTabs selected={tab} onSelect={selectTab} />
      {showFilterRow ? (
        <HomeFilterChips
          filters={filters}
          onChange={setFilters}
          onReset={reset}
          unchanged={!isModified}
          followedOnly={showDefaultStores}
        />
      ) : null}
    </Animated.View>
  );

  return (
    // The safe area takes the header color, so the status bar strip and the header look as one.
    <SafeAreaView testID="home-safe-area" style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
      <View testID="home-content" style={[styles.content, { backgroundColor: colors.surface }]}>
      <HomeFeed
        key={tab}
        loading={loading}
        // After a failed page no more products are on their way, so none are held back.
        hasMore={moreFailed ? false : hasMore}
        refreshing={refreshing}
        onRefresh={refresh}
        products={products}
        onProductPress={handleProductPress}
        emptyComponent={emptyComponent}
        listHeaderComponent={listHeaderSpacer}
        inlineCard={signedOut ? homeInvitation : null}
        onScroll={onScroll}
        refreshOffset={topCover}
        onEndReached={loadMore}
        listFooterComponent={
          moreFailed ? (
            <NextPageError onRetry={retryMore} retrying={loadingMore} />
          ) : loadingMore ? (
            <ActivityIndicator style={styles.pageSpinner} color={colors.tabActive} accessibilityLabel="Loading more" />
          ) : null
        }
      />

      {stickyHeader}

      {panelOpen ? (
        <Animated.View
          testID="home-filter-panel"
          onLayout={e => setPanelHeight(e.nativeEvent.layout.height)}
          style={[
            styles.panel,
            { top: fullHeight, transform: [{ translateY: headerMotion.translateY }], backgroundColor: colors.background },
          ]}
        >
          <SearchFilterBar
            filters={filters}
            facets={facets}
            facetsLoading={facetsLoading}
            facetsError={facetsError}
            onRetryFacets={retryFacets}
            onChange={setFilters}
            hideChips
            openGroup={openGroup}
            onOpenGroupChange={setOpenGroup}
          />
        </Animated.View>
      ) : null}
      </View>

    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  // Hides what the header slides past the top edge, so it does not draw over the status bar.
  content: { flex: 1, overflow: 'hidden' },
  pageSpinner: { paddingVertical: 16 },
  stickyHeader: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    borderBottomWidth: HEADER_BORDER_WIDTH,
  },
  logoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: HEADER_ROW_HEIGHT,
    paddingLeft: HEADER_SIDE_PAD,
    paddingRight: ICON_EDGE_PAD,
  },
  wordmark: { flex: 1, alignItems: 'flex-start' },
  searchField: { flex: 1 },
  iconButton: { width: ICON_TOUCH_SIZE, height: ICON_TOUCH_SIZE, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 8, right: 8, width: 10, height: 10, borderRadius: 5, borderWidth: 1.5 },
  panel: { position: 'absolute', left: 0, right: 0, paddingTop: 4 },
});

export default HomeScreen;