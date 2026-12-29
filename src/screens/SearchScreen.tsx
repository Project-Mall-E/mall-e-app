// src/screens/SearchScreen.tsx
import React, { useState, useCallback, useEffect, useMemo, memo } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import Toast from 'react-native-toast-message';
import { Text } from '../components/AppText';
import { SafeAreaView } from 'react-native-safe-area-context';
import ScreenHeader from '../navigation/ScreenHeader';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useProducts } from '../hooks/useProducts';
import { useStores } from '../hooks/useStores';
import { useProfileFilters } from '../hooks/useProfileFilters';
import { useSupabaseProductSearch } from '../hooks/useSupabaseProductSearch';
import { useSubscribedStores, useUserActions } from '../context/UserContext';
import SearchBar from '../components/SearchBar';
import { useTheme } from '../context/ThemeContext';
import StoreRow from '../components/StoreRow';
import UnderlineTabs from '../components/UnderlineTabs';
import { FEED } from '../components/feedLayout';
import EmptyState from '../components/EmptyState';
import NextPageError from '../components/NextPageError';
import DiscoverySection from '../components/DiscoverySection';
import ProductGrid from '../components/ProductGrid';
import SearchFilterBar from '../components/SearchFilterBar';
import FewMatchesNotice from '../components/FewMatchesNotice';
import { fewMatches, usesSavedSizes } from '../utils/fewMatches';
import { EMPTY_FILTERS, hasActiveFilters, tagSearch } from '../utils/searchFilters';
import { describeSizes } from '../utils/filterChips';
import { hasSizeFilter, withoutSizes } from '../utils/sizeFilters';
import {
  applyTagFilter,
  shufflePick,
  DISCOVERY_ROW_LIMIT,
} from '../utils/discoveryFeed';
import { RootStackParamList, BottomTabParamList, Product } from '../types';
import { formatStoreName } from '../utils/storeName';
import { storeMatchesQuery } from '../utils/groupStoresByLetter';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;
type FilterType = 'all' | 'stores' | 'products';

/** Future: load from UserContext / profile when default tags are supported. */
const DISCOVERY_DEFAULT_TAGS: string[] = [];

const RESULT_TABS = [
  { key: 'all', label: 'All' },
  { key: 'stores', label: 'Stores' },
  { key: 'products', label: 'Products' },
] as const;

type SearchStoresProps = {
  stores: string[];
  subscribedStores: string[];
  toggleStoreSubscription: (s: string) => void;
  /** Side margins of the rows and title; 0 inside the product grid, which has its own. */
  sidePad: number;
};

const SearchStores = memo(function SearchStores({
  stores,
  subscribedStores,
  toggleStoreSubscription,
  sidePad,
}: SearchStoresProps) {
  const { colors } = useTheme();
  return (
    <View>
      <Text style={[styles.sectionTitle, { color: colors.text, paddingHorizontal: sidePad }]}>
        Stores ({stores.length})
      </Text>
      {stores.map(store => (
        <StoreRow
          key={store}
          name={formatStoreName(store)}
          following={subscribedStores.includes(store)}
          onToggle={() => toggleStoreSubscription(store)}
          padLeft={sidePad}
          padRight={sidePad}
        />
      ))}
    </View>
  );
});

const SearchScreen = () => {
  const navigation = useNavigation<NavigationProp>();
  const subscribedStores = useSubscribedStores();
  const { toggleStoreSubscription } = useUserActions();
  const {
    stores: allStores,
    loading: storesLoading,
    error: storesError,
    refetch: refetchStores,
  } = useStores();
  const { colors } = useTheme();
  const [activeFilter, setActiveFilter] = useState<FilterType>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [discoveryShuffleKey, setDiscoveryShuffleKey] = useState(0);
  const [discoveryRefreshing, setDiscoveryRefreshing] = useState(false);

  // Search starts from the shopping profile (and followed stores). Changes stay on Search and never write to the profile.
  const { filters, isModified, setFilters, reset: resetToProfile } = useProfileFilters();

  // A tag tapped on Explore replaces the query and the filters, so the profile cannot hide its results.
  const tag = useRoute<RouteProp<BottomTabParamList, 'Search'>>().params?.tag;
  useEffect(() => {
    if (!tag) return;
    const search = tagSearch(tag);
    if (search) {
      setSearchQuery(search.query);
      setFilters(search.filters);
      setActiveFilter('all');
    }
    // Cleared so that a second tap on the same tag applies it again.
    (navigation as unknown as BottomTabNavigationProp<BottomTabParamList, 'Search'>).setParams({ tag: undefined });
  }, [tag, navigation, setFilters]);

  const {
    data: rpcProducts,
    loading: searchLoading,
    loadingMore: searchLoadingMore,
    loadMore: loadMoreResults,
    moreFailed: searchMoreFailed,
    retryMore: retryMoreResults,
    error: searchError,
    retry: retrySearch,
    facets,
    facetsLoading,
    facetsError,
    retryFacets,
  } = useSupabaseProductSearch(searchQuery, filters);

  const filtersActive = hasActiveFilters(filters);
  const hasQueryText = searchQuery.trim() !== '';
  const queryActive = hasQueryText || filtersActive;
  // The discovery rows show only without words and filters, so their products load only then.
  // A tag still in the route params is about to become a query or a filter.
  const { products, loading, failed, refreshProducts } = useProducts({
    enabled: !queryActive && !tag,
    stores: storesLoading ? null : allStores,
  });
  // With filters but no words, only products can match, so the All/Stores/Products switch does not apply.
  const effectiveFilter: FilterType = hasQueryText ? activeFilter : 'products';

  const filteredForTags = useMemo(
    () => applyTagFilter(products, DISCOVERY_DEFAULT_TAGS),
    [products]
  );

  const newItemsRow = useMemo(() => {
    return shufflePick(filteredForTags, DISCOVERY_ROW_LIMIT, discoveryShuffleKey);
  }, [filteredForTags, discoveryShuffleKey]);

  const discoverShopsRow = useMemo(() => {
    const pool = products.filter(p => !subscribedStores.includes(p.store));
    const tagged = applyTagFilter(pool, DISCOVERY_DEFAULT_TAGS);
    return shufflePick(tagged, DISCOVERY_ROW_LIMIT, discoveryShuffleKey);
  }, [products, subscribedStores, discoveryShuffleKey]);

  const moreRow = useMemo(() => {
    const seen = new Set([...newItemsRow, ...discoverShopsRow].map(p => p.item_link));
    return shufflePick(
      filteredForTags.filter(p => !seen.has(p.item_link)),
      DISCOVERY_ROW_LIMIT,
      discoveryShuffleKey
    );
  }, [filteredForTags, newItemsRow, discoverShopsRow, discoveryShuffleKey]);

  const discoveryLoading = loading && products.length === 0;
  // With no products and a failed load, nothing is known about the shop, so the rows cannot say it is empty.
  const discoveryFailed = failed && !loading && products.length === 0;

  const getFilteredStores = () =>
    !searchQuery.trim() ? [] : allStores.filter(s => storeMatchesQuery(s, searchQuery));

  const filteredStores = getFilteredStores();

  const handleProductPress = useCallback(
    (product: Product) => {
      navigation.navigate('ProductDetail', { product });
    },
    [navigation]
  );

  const handleDiscoveryRefresh = useCallback(async () => {
    setDiscoveryRefreshing(true);
    try {
      void refetchStores();
      const outcome = await refreshProducts();
      // Only new products get a new order: after a failure the rows stay as they are.
      if (outcome === 'loaded') setDiscoveryShuffleKey(k => k + 1);
      if (outcome === 'failed') {
        Toast.show({
          type: 'error',
          text1: 'Could not refresh',
          text2: 'Check your connection and try again.',
          position: 'bottom',
        });
      }
    } finally {
      setDiscoveryRefreshing(false);
    }
  }, [refreshProducts, refetchStores]);

  const retryDiscovery = () => {
    if (storesError) refetchStores();
    void refreshProducts();
  };

  const showStores = effectiveFilter === 'all' || effectiveFilter === 'stores';
  const showProducts = effectiveFilter === 'all' || effectiveFilter === 'products';

  const productsHitOrLoading = searchLoading || rpcProducts.length > 0;
  const productSearchFailed = searchError != null;

  const hasResults = useMemo(() => {
    if (!hasQueryText && !filtersActive) return false;
    if (effectiveFilter === 'stores') return filteredStores.length > 0;
    if (effectiveFilter === 'products') return productsHitOrLoading || productSearchFailed;
    return (showStores && filteredStores.length > 0) || productsHitOrLoading || productSearchFailed;
  }, [
    hasQueryText,
    filtersActive,
    effectiveFilter,
    filteredStores.length,
    productsHitOrLoading,
    productSearchFailed,
    showStores,
  ]);

  const listHeader = useMemo(() => {
    if (effectiveFilter !== 'all') return null;
    if (filteredStores.length === 0) return null;
    return (
      <View>
        <SearchStores
          stores={filteredStores}
          subscribedStores={subscribedStores}
          toggleStoreSubscription={toggleStoreSubscription}
          sidePad={0}
        />
        <Text style={[styles.sectionTitle, styles.productsTitle, { color: colors.text }]}>Products</Text>
      </View>
    );
  }, [effectiveFilter, filteredStores, colors, subscribedStores, toggleStoreSubscription]);

  const productEmptyMessage = filtersActive ? 'No products match these filters' : 'No products found';

  // The store names may have failed to load for the same reason as the search, so Retry loads them too.
  const handleRetry = () => {
    retrySearch();
    if (storesError) refetchStores();
  };

  // A gender default can hide what the user wants, so it is the first thing the empty state offers to drop.
  const dropGender = hasQueryText && showProducts && filters.gender !== null;
  // Filters do not apply to store names, so clearing them cannot help on the Stores tab.
  const filtersCanHelp = filtersActive && effectiveFilter !== 'stores';
  const showAllSizes = () => filters.fit && setFilters({ ...filters, fit: { ...filters.fit, allSizes: true } });
  const emptyActionLabel = dropGender ? 'Search all genders' : filtersCanHelp ? 'Clear filters' : 'Clear search';
  const emptyAction = dropGender
    ? () => setFilters({ ...filters, gender: null, fit: null })
    : filtersCanHelp
      ? () => setFilters(EMPTY_FILTERS)
      : () => setSearchQuery('');

  // Filters do not apply to store names, so these are only for an empty product list.
  const savedSizeEmptyState = usesSavedSizes(filters) && effectiveFilter !== 'stores' ? (
    <EmptyState
      icon="resize-outline"
      title={hasQueryText ? `No results for "${searchQuery.trim()}" in your sizes` : 'No products match your sizes'}
      hint="Show all sizes to see more."
      actionLabel="Show all sizes"
      onAction={showAllSizes}
    />
  ) : null;
  const sizeEmptyState = savedSizeEmptyState ?? (hasSizeFilter(filters) && effectiveFilter !== 'stores' ? (
    <EmptyState
      icon="resize-outline"
      title={
        hasQueryText
          ? `No results for "${searchQuery.trim()}" in ${describeSizes(filters)}`
          : `No products match ${describeSizes(filters)}`
      }
      hint="Try another size, or remove the size filter."
      actionLabel="Remove size filter"
      onAction={() => setFilters(withoutSizes(filters))}
    />
  ) : null);

  const errorState = (title: string) => (
    <EmptyState
      icon="cloud-offline-outline"
      title={title}
      hint="Check your connection and try again."
      actionLabel="Retry"
      onAction={handleRetry}
    />
  );

  const renderSearchResults = () => {
    // Without the store names, "no stores match" would be a guess.
    if (effectiveFilter === 'stores') {
      if (storesError) return errorState('Stores could not load');
      if (storesLoading) {
        return <ActivityIndicator style={styles.pageSpinner} color={colors.tabActive} accessibilityLabel="Loading stores" />;
      }
    }

    if (!hasResults) {
      if (sizeEmptyState) return sizeEmptyState;
      return (
        <EmptyState
          icon="search-outline"
          title={
            effectiveFilter === 'stores'
              ? `No stores match "${searchQuery.trim()}"`
              : hasQueryText
                ? `No results for "${searchQuery.trim()}"`
                : 'No products match these filters'
          }
          hint={filtersCanHelp ? 'Try removing a filter.' : 'Check the spelling or try a different word.'}
          actionLabel={emptyActionLabel}
          onAction={emptyAction}
        />
      );
    }

    if (effectiveFilter === 'stores') {
      return (
        <ScrollView style={styles.flex} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <SearchStores
            stores={filteredStores}
            subscribedStores={subscribedStores}
            toggleStoreSubscription={toggleStoreSubscription}
            sidePad={FEED.sidePad}
          />
        </ScrollView>
      );
    }

    if (showProducts) {
      return (
        <View style={styles.flex}>
          <FewMatchesNotice
            known={searchLoading ? null : fewMatches(filters, rpcProducts)}
            onShowAll={showAllSizes}
            style={styles.fewMatches}
          />
          <ProductGrid
            products={rpcProducts}
            onProductPress={handleProductPress}
            loading={searchLoading}
            listHeaderComponent={listHeader}
            emptyMessage={productEmptyMessage}
            emptyComponent={
              searchError ? errorState('Search could not load') : sizeEmptyState
            }
            onEndReached={loadMoreResults}
            listFooterComponent={
              searchMoreFailed ? (
                <NextPageError onRetry={retryMoreResults} retrying={searchLoadingMore} />
              ) : searchLoadingMore ? (
                <ActivityIndicator style={styles.pageSpinner} color={colors.tabActive} accessibilityLabel="Loading more" />
              ) : null
            }
          />
        </View>
      );
    }

    return null;
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
      <ScreenHeader title="Search" />

      <View style={[styles.searchWrapper, { backgroundColor: colors.background }]}>
        <SearchBar value={searchQuery} onChangeText={setSearchQuery} placeholder="Search all stores" />
      </View>

      <SearchFilterBar
        filters={filters}
        facets={facets}
        facetsLoading={facetsLoading}
        facetsError={facetsError}
        onRetryFacets={retryFacets}
        onChange={setFilters}
        modified={isModified}
        onReset={resetToProfile}
      />

      {hasQueryText ? (
        <View style={[styles.tabs, { borderBottomColor: colors.border }]}>
          <UnderlineTabs tabs={RESULT_TABS} selected={activeFilter} onSelect={setActiveFilter} testIDPrefix="search-tab" />
        </View>
      ) : null}

      {!queryActive ? (
        <ScrollView
          testID="search-discovery"
          style={styles.content}
          contentContainerStyle={[styles.discoveryScrollContent, discoveryFailed && styles.discoveryFailed]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={discoveryRefreshing}
              onRefresh={handleDiscoveryRefresh}
              tintColor={colors.tabActive}
            />
          }
        >
          {discoveryFailed ? (
            <EmptyState
              icon="cloud-offline-outline"
              title="Products could not load"
              hint="Check your connection and try again."
              actionLabel="Retry"
              onAction={retryDiscovery}
            />
          ) : (
            <>
              <DiscoverySection
                eyebrow="For you"
                title="New Items"
                products={newItemsRow}
                onProductPress={handleProductPress}
                loading={discoveryLoading}
                emptyMessage="No products yet. Pull to refresh."
              />
              <DiscoverySection
                title="From shops you don't follow"
                products={discoverShopsRow}
                onProductPress={handleProductPress}
                loading={discoveryLoading}
                emptyMessage={
                  products.length === 0
                    ? 'No products yet. Pull to refresh.'
                    : allStores.length > 0 && allStores.every(store => subscribedStores.includes(store))
                      ? "You're following every shop we have — nice! We are constantly adding new stores and products, so check back soon."
                      : "Nothing new from shops you don't follow yet. Use Search or the Stores tab to find more."
                }
              />
              {discoveryLoading || moreRow.length > 0 ? (
                <DiscoverySection
                  title="More to explore"
                  products={moreRow}
                  onProductPress={handleProductPress}
                  loading={discoveryLoading}
                />
              ) : null}
            </>
          )}
        </ScrollView>
      ) : (
        <View style={styles.content}>{renderSearchResults()}</View>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  flex: { flex: 1 },
  searchWrapper: { flexDirection: 'row', paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12 },
  tabs: { borderBottomWidth: StyleSheet.hairlineWidth },
  content: { flex: 1 },
  pageSpinner: { paddingVertical: 16 },
  fewMatches: { paddingHorizontal: 16 },
  discoveryScrollContent: { paddingTop: 16, paddingBottom: 32 },
  discoveryFailed: { flexGrow: 1 },
  sectionTitle: { fontSize: 17, fontWeight: '600', paddingTop: 16, paddingBottom: 4 },
  productsTitle: { paddingTop: 24, paddingBottom: 0 },
});

export default SearchScreen;
