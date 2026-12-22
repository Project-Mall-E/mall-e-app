// src/screens/SearchScreen.tsx
import React, { useState, useCallback, useMemo, memo } from 'react';
import {
  View,
  StyleSheet,
  Pressable,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { Text } from '../components/AppText';
import { SafeAreaView } from 'react-native-safe-area-context';
import ScreenHeader from '../navigation/ScreenHeader';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { useProducts } from '../hooks/useProducts';
import { useStores } from '../hooks/useStores';
import { useProfileFilters } from '../hooks/useProfileFilters';
import { useSupabaseProductSearch } from '../hooks/useSupabaseProductSearch';
import { useUser } from '../context/UserContext';
import SearchBar from '../components/SearchBar';
import { useTheme, lightColors } from '../context/ThemeContext';
import EmptyState from '../components/EmptyState';
import DiscoverySection from '../components/DiscoverySection';
import ProductGrid from '../components/ProductGrid';
import SearchFilterBar from '../components/SearchFilterBar';
import { EMPTY_FILTERS, hasActiveFilters } from '../utils/searchFilters';
import {
  applyTagFilter,
  shufflePick,
  DISCOVERY_ROW_LIMIT,
} from '../utils/discoveryFeed';
import { RootStackParamList, Product } from '../types';
import { formatStoreName } from '../utils/storeName';
import { storeMatchesQuery } from '../utils/groupStoresByLetter';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;
type FilterType = 'all' | 'stores' | 'products';

/** Future: load from UserContext / profile when default tags are supported. */
const DISCOVERY_DEFAULT_TAGS: string[] = [];

type SearchStoresHeaderProps = {
  colors: typeof lightColors;
  filteredStores: string[];
  subscribedStores: string[];
  toggleStoreSubscription: (s: string) => void;
};

const SearchStoresHeader = memo(function SearchStoresHeader({
  colors,
  filteredStores,
  subscribedStores,
  toggleStoreSubscription,
}: SearchStoresHeaderProps) {
  return (
    <View style={headerStyles.headerRoot}>
      {filteredStores.length > 0 ? (
        <View style={headerStyles.block}>
          <Text style={[headerStyles.sectionTitle, { color: colors.text }]}>
            Stores ({filteredStores.length})
          </Text>
          <View style={[headerStyles.storesList, { backgroundColor: colors.surfaceRaised, borderColor: colors.border }]}>
            {filteredStores.map((store, index) => {
              const isSubscribed = subscribedStores.includes(store);
              return (
                <View
                  key={store}
                  style={[
                    headerStyles.storeItem,
                    { borderBottomColor: colors.border },
                    index === filteredStores.length - 1 && headerStyles.storeItemLast,
                  ]}
                >
                  <View style={headerStyles.storeInfo}>
                    <View
                      style={[
                        headerStyles.storeIconContainer,
                        { backgroundColor: colors.surface },
                        isSubscribed && { backgroundColor: colors.accentMuted },
                      ]}
                    >
                      <Ionicons
                        name={isSubscribed ? 'storefront' : 'storefront-outline'}
                        size={20}
                        color={isSubscribed ? colors.tabActive : colors.textTertiary}
                      />
                    </View>
                    <Text style={[headerStyles.storeName, { color: colors.text }]}>{formatStoreName(store)}</Text>
                  </View>
                  <Pressable
                    style={headerStyles.subscribeButton}
                    onPress={() => toggleStoreSubscription(store)}
                    hitSlop={8}
                  >
                    <Ionicons
                      name={isSubscribed ? 'checkmark-circle' : 'add-circle-outline'}
                      size={26}
                      color={colors.tabActive}
                    />
                  </Pressable>
                </View>
              );
            })}
          </View>
        </View>
      ) : null}

      {filteredStores.length > 0 ? (
        <Text style={[headerStyles.productsHeading, { color: colors.text }]}>Products</Text>
      ) : null}
    </View>
  );
});

const headerStyles = StyleSheet.create({
  headerRoot: { paddingBottom: 8 },
  block: { marginBottom: 16 },
  sectionTitle: { fontSize: 20, fontWeight: '700', paddingHorizontal: 4, marginBottom: 12 },
  productsHeading: { fontSize: 20, fontWeight: '700', paddingHorizontal: 4, marginBottom: 4, marginTop: 8 },
  storesList: { borderRadius: 12, overflow: 'hidden', borderWidth: 1 },
  storeItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  storeItemLast: { borderBottomWidth: 0 },
  storeInfo: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  storeIconContainer: { width: 40, height: 40, borderRadius: 20, justifyContent: 'center', alignItems: 'center' },
  storeName: { fontSize: 17, fontWeight: '600' },
  subscribeButton: { padding: 4 },
});

const SearchScreen = () => {
  const navigation = useNavigation<NavigationProp>();
  const { subscribedStores, toggleStoreSubscription } = useUser();
  const { products, loading, refreshProducts } = useProducts();
  const { stores: allStores } = useStores();
  const { colors } = useTheme();
  const [activeFilter, setActiveFilter] = useState<FilterType>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [discoveryShuffleKey, setDiscoveryShuffleKey] = useState(0);
  const [discoveryRefreshing, setDiscoveryRefreshing] = useState(false);

  // Search starts from the shopping profile (and followed stores). Changes stay on Search and never write to the profile.
  const { filters, isModified, setFilters, reset: resetToProfile } = useProfileFilters();

  const {
    data: rpcProducts,
    loading: searchLoading,
    loadingMore: searchLoadingMore,
    loadMore: loadMoreResults,
    error: searchError,
    facets,
  } = useSupabaseProductSearch(searchQuery, filters);

  const filtersActive = hasActiveFilters(filters);
  const hasQueryText = searchQuery.trim() !== '';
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

  const getFilteredStores = () =>
    !searchQuery.trim() ? [] : allStores.filter(s => storeMatchesQuery(s, searchQuery));

  const filteredStores = getFilteredStores();

  const handleProductPress = useCallback(
    (product: Product) => {
      navigation.navigate('ProductDetail', { product });
    },
    [navigation]
  );

  const handleTagPress = useCallback(
    (tag: string) => {
      setSearchQuery(tag);
      setActiveFilter('products');
    },
    []
  );

  const handleDiscoveryRefresh = useCallback(async () => {
    setDiscoveryRefreshing(true);
    try {
      setDiscoveryShuffleKey(k => k + 1);
      await refreshProducts();
    } finally {
      setDiscoveryRefreshing(false);
    }
  }, [refreshProducts]);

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

  const queryActive = hasQueryText || filtersActive;

  const listHeader = useMemo(() => {
    if (effectiveFilter !== 'all') return null;
    if (filteredStores.length === 0) return null;
    return (
      <SearchStoresHeader
        colors={colors}
        filteredStores={filteredStores}
        subscribedStores={subscribedStores}
        toggleStoreSubscription={toggleStoreSubscription}
      />
    );
  }, [effectiveFilter, filteredStores, colors, subscribedStores, toggleStoreSubscription]);

  const productEmptyMessage = searchError
    ? 'Search could not load results. Check your connection and try again.'
    : filtersActive
      ? 'No products match these filters'
      : 'No products found';

  // A gender default can hide what the user wants, so it is the first thing the empty state offers to drop.
  const dropGender = hasQueryText && showProducts && filters.gender !== null;
  // Filters do not apply to store names, so clearing them cannot help on the Stores tab.
  const filtersCanHelp = filtersActive && effectiveFilter !== 'stores';
  const emptyActionLabel = dropGender ? 'Search all genders' : filtersCanHelp ? 'Clear filters' : 'Clear search';
  const emptyAction = dropGender
    ? () => setFilters({ ...filters, gender: null })
    : filtersCanHelp
      ? () => setFilters(EMPTY_FILTERS)
      : () => setSearchQuery('');

  const renderSearchResults = () => {
    if (!hasResults) {
      // A failed product search says nothing about a stores-only search.
      const showProductError = searchError != null && showProducts;
      return (
        <EmptyState
          icon="search-outline"
          title={
            showProductError
              ? 'Search could not load'
              : effectiveFilter === 'stores'
                ? `No stores match "${searchQuery.trim()}"`
                : hasQueryText
                ? `No results for "${searchQuery.trim()}"`
                : 'No products match these filters'
          }
          hint={
            showProductError
              ? productEmptyMessage
              : filtersCanHelp
                ? 'Try removing a filter.'
                : 'Check the spelling or try a different word.'
          }
          actionLabel={emptyActionLabel}
          onAction={emptyAction}
        />
      );
    }

    if (effectiveFilter === 'stores') {
      return (
        <ScrollView style={styles.flex} showsVerticalScrollIndicator={false}>
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Stores ({filteredStores.length})</Text>
            <View style={[styles.storesList, { backgroundColor: colors.surfaceRaised, borderColor: colors.border }]}>
              {filteredStores.map((store, index) => {
                const isSubscribed = subscribedStores.includes(store);
                return (
                  <View
                    key={store}
                    style={[
                      styles.storeItem,
                      { borderBottomColor: colors.border },
                      index === filteredStores.length - 1 && styles.storeItemLast,
                    ]}
                  >
                    <View style={styles.storeInfo}>
                      <View
                        style={[
                          styles.storeIconContainer,
                          { backgroundColor: colors.surface },
                          isSubscribed && { backgroundColor: colors.accentMuted },
                        ]}
                      >
                        <Ionicons
                          name={isSubscribed ? 'storefront' : 'storefront-outline'}
                          size={20}
                          color={isSubscribed ? colors.tabActive : colors.textTertiary}
                        />
                      </View>
                      <Text style={[styles.storeName, { color: colors.text }]}>{formatStoreName(store)}</Text>
                    </View>
                    <Pressable
                      style={styles.subscribeButton}
                      onPress={() => toggleStoreSubscription(store)}
                      hitSlop={8}
                    >
                      <Ionicons
                        name={isSubscribed ? 'checkmark-circle' : 'add-circle-outline'}
                        size={26}
                        color={colors.tabActive}
                      />
                    </Pressable>
                  </View>
                );
              })}
            </View>
          </View>
        </ScrollView>
      );
    }

    if (showProducts) {
      return (
        <View style={styles.flex}>
          <ProductGrid
            products={rpcProducts}
            onProductPress={handleProductPress}
            onTagPress={handleTagPress}
            loading={searchLoading}
            listHeaderComponent={listHeader}
            emptyMessage={productEmptyMessage}
            onEndReached={loadMoreResults}
            listFooterComponent={
              searchLoadingMore ? (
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
        onChange={setFilters}
        modified={isModified}
        onReset={resetToProfile}
      />

      {hasQueryText ? (
        <View style={[styles.filterContainer, { backgroundColor: colors.background, borderBottomColor: colors.border }]}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterScrollContent}>
            {(['all', 'stores', 'products'] as FilterType[]).map(f => (
              <Pressable
                key={f}
                style={[
                  styles.filterPill,
                  { backgroundColor: colors.surface },
                  activeFilter === f && { backgroundColor: colors.tabActive },
                ]}
                onPress={() => setActiveFilter(f)}
              >
                {f !== 'all' && (
                  <Ionicons
                    name={f === 'stores' ? 'storefront' : 'grid'}
                    size={16}
                    color={activeFilter === f ? colors.primaryText : colors.textTertiary}
                    style={styles.filterPillIcon}
                  />
                )}
                <Text
                  style={[
                    styles.filterPillText,
                    activeFilter === f ? { color: colors.primaryText } : { color: colors.textTertiary },
                  ]}
                >
                  {f.charAt(0).toUpperCase() + f.slice(1)}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}

      {!queryActive ? (
        <ScrollView
          style={styles.content}
          contentContainerStyle={styles.discoveryScrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={discoveryRefreshing}
              onRefresh={handleDiscoveryRefresh}
              tintColor={colors.tabActive}
            />
          }
        >
          <View style={styles.discoverySections}>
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
          </View>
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
  filterContainer: { paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  filterScrollContent: { paddingHorizontal: 16, gap: 8 },
  filterPill: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20 },
  filterPillIcon: { marginRight: 4 },
  filterPillText: { fontSize: 15, fontWeight: '600' },
  content: { flex: 1 },
  pageSpinner: { paddingVertical: 16 },
  discoveryScrollContent: { paddingTop: 8, paddingBottom: 32 },
  discoverySections: { paddingHorizontal: 16 },
  section: { marginTop: 8, marginBottom: 8 },
  sectionTitle: { fontSize: 20, fontWeight: '700', paddingHorizontal: 20, marginBottom: 12 },
  storesList: { marginHorizontal: 16, borderRadius: 12, overflow: 'hidden', borderWidth: 1 },
  storeItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  storeItemLast: { borderBottomWidth: 0 },
  storeInfo: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  storeIconContainer: { width: 40, height: 40, borderRadius: 20, justifyContent: 'center', alignItems: 'center' },
  storeName: { fontSize: 17, fontWeight: '600' },
  subscribeButton: { padding: 4 },
});

export default SearchScreen;
