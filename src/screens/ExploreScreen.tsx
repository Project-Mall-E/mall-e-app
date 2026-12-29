// src/screens/ExploreScreen.tsx
import React, { useState, useCallback, useMemo } from 'react';
import { View, StyleSheet, Pressable } from 'react-native';
import { Text } from '../components/AppText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import ProductFeed from '../components/ProductFeed';
import FilterModal from '../components/FilterModal';
import LogoLoader from '../components/LogoLoader';
import EmptyState from '../components/EmptyState';
import NextPageError from '../components/NextPageError';
import FewMatchesNotice from '../components/FewMatchesNotice';
import { useExploreProducts } from '../hooks/useExploreProducts';
import { useShoppingProfile } from '../hooks/useShoppingProfile';
import { fitHasSizes, profileFit, sectionsLabel } from '../utils/profileFit';
import { fewMatches } from '../utils/fewMatches';
import { EMPTY_FILTERS } from '../utils/searchFilters';
import { useTheme } from '../context/ThemeContext';
import { RootStackParamList, Product } from '../types';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

/**
 * Explore has no title on purpose: the feed is a full-bleed, full-screen pager
 * (one product per page) and a header would cut every page. The filter button
 * floats over the feed instead.
 */
const ExploreScreen = () => {
  const { navigate } = useNavigation<NavigationProp>();
  const { colors, dark } = useTheme();
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();

  const [showFilter, setShowFilter] = useState(false);
  const [selectedStores, setSelectedStores] = useState<string[]>([]);
  const { shoppingFor, sizePreferences } = useShoppingProfile();
  const savedFit = useMemo(() => profileFit(shoppingFor, sizePreferences), [shoppingFor, sizePreferences]);
  /** The chip was tapped: all sizes, or with no saved sizes all sections. The profile does not change. */
  const [showAll, setShowAll] = useState(false);
  const hasSizes = savedFit !== null && fitHasSizes(savedFit);
  const fit = useMemo(() => {
    if (!savedFit || !showAll) return savedFit;
    return fitHasSizes(savedFit) ? { ...savedFit, allSizes: true } : null;
  }, [savedFit, showAll]);
  const { products, loading, failed, refreshing, loadMore, loadingMore, moreFailed, retryMore, refresh } =
    useExploreProducts(selectedStores, fit);
  const fewKnown = loading ? null : fewMatches({ ...EMPTY_FILTERS, fit }, products);
  const profileLabel = !savedFit
    ? null
    : showAll
      ? 'Reset to my profile'
      : hasSizes
        ? 'Your sizes'
        : sectionsLabel(savedFit.sections);

  const handleRefresh = useCallback(() => {
    setSelectedStores([]);
    refresh();
  }, [refresh]);

  const handleTagPress = useCallback((tag: string) => {
    navigate('MainTabs', { screen: 'Search', params: { tag } });
  }, [navigate]);

  const handleProductPress = useCallback((product: Product) => {
    navigate('ProductDetail', { product });
  }, [navigate]);

  const emptyState = failed ? (
    <EmptyState
      icon="cloud-offline-outline"
      title="Could not load Explore"
      hint="Check your connection and try again."
      actionLabel="Retry"
      onAction={refresh}
    />
  ) : fit && fitHasSizes(fit) && !fit.allSizes ? (
    <EmptyState
      icon="resize-outline"
      title="No products match your sizes"
      hint="Show all sizes to see more."
      actionLabel="Show all sizes"
      onAction={() => setShowAll(true)}
    />
  ) : selectedStores.length > 0 ? (
    <EmptyState
      icon="funnel-outline"
      title="No products match this filter"
      hint="Try other stores or clear the filter."
      actionLabel="Clear filter"
      onAction={() => setSelectedStores([])}
    />
  ) : (
    <EmptyState
      icon="bag-outline"
      title="No products yet"
      hint="Check again later."
      actionLabel="Refresh"
      onAction={refresh}
    />
  );

  const filterIconColor =
    selectedStores.length > 0 ? colors.primaryText : dark ? colors.inverseText : colors.text;
  // The same surface as the filter button, so both read over a photo.
  const floating = {
    backgroundColor: dark ? 'rgba(0,0,0,0.45)' : colors.surfaceRaised,
    borderColor: dark ? 'rgba(255,255,255,0.35)' : colors.border,
  };
  const floatingText = dark ? colors.inverseText : colors.text;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* The photos are shaded at the top, so the icons must be light in both themes.
          The tab stays mounted, so only ask for that while Explore is the screen on show. */}
      {isFocused && products.length > 0 ? <StatusBar style="light" /> : null}
      <View style={[styles.filterWrap, { top: insets.top + 12 }]} pointerEvents="box-none">
        <Pressable
          style={[
            styles.filterButton,
            floating,
            selectedStores.length > 0 && { backgroundColor: colors.tabActive, borderColor: 'rgba(255,255,255,0.25)' },
          ]}
          onPress={() => setShowFilter(true)}
          accessibilityRole="button"
          accessibilityLabel="Filter stores"
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Ionicons name="options-outline" size={24} color={filterIconColor} />
          {selectedStores.length > 0 && (
            <View style={[styles.filterBadge, { backgroundColor: colors.error, borderColor: colors.surfaceRaised }]}>
              <Text style={[styles.filterBadgeText, { color: colors.inverseText }]}>{selectedStores.length}</Text>
            </View>
          )}
        </Pressable>
      </View>

      {profileLabel ? (
        <View style={[styles.profileWrap, { top: insets.top + 12 }]} pointerEvents="box-none">
          <Pressable
            testID="explore-profile-chip"
            style={[styles.profileChip, floating]}
            onPress={() => setShowAll(v => !v)}
            accessibilityRole="button"
            accessibilityState={{ selected: !showAll }}
            accessibilityLabel={
              showAll ? profileLabel : `${profileLabel}, tap to show ${hasSizes ? 'all sizes' : 'everything'}`
            }
          >
            <Text style={[styles.profileChipText, { color: floatingText }]} numberOfLines={1}>
              {profileLabel}
            </Text>
            <Ionicons name={showAll ? 'refresh' : 'close'} size={16} color={floatingText} />
          </Pressable>
          {fewKnown !== null && products.length > 0 ? (
            <FewMatchesNotice
              known={fewKnown}
              onShowAll={() => setShowAll(true)}
              style={[styles.fewMatches, { backgroundColor: colors.surfaceRaised }]}
            />
          ) : null}
        </View>
      ) : null}

      <View style={[styles.feedContainer, { backgroundColor: colors.background }]}>
        {products.length === 0 ? (
          loading ? (
            <View style={styles.loader}>
              <LogoLoader />
            </View>
          ) : (
            emptyState
          )
        ) : (
          <ProductFeed
            products={products}
            onProductPress={handleProductPress}
            onTagPress={handleTagPress}
            onRefresh={handleRefresh}
            refreshing={refreshing}
            onEndReached={loadMore}
            lastPage={moreFailed ? <NextPageError onRetry={retryMore} retrying={loadingMore} /> : null}
          />
        )}
      </View>

      <FilterModal
        visible={showFilter}
        onClose={() => setShowFilter(false)}
        selectedStores={selectedStores}
        onStoresChange={setSelectedStores}
        showSubscribedOnly={false}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  filterWrap: { position: 'absolute', right: 16, zIndex: 10 },
  feedContainer: { flex: 1 },
  // Leaves room for the filter button on the right.
  profileWrap: { position: 'absolute', left: 16, right: 76, zIndex: 10, gap: 8, alignItems: 'flex-start' },
  profileChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '100%',
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
  },
  profileChipText: { fontSize: 14, fontWeight: '600', flexShrink: 1 },
  fewMatches: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12 },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  filterButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
    alignItems: 'center',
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

export default ExploreScreen;
