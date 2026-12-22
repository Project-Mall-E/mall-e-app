// src/screens/ExploreScreen.tsx
import React, { useState, useCallback } from 'react';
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
import { useExploreProducts } from '../hooks/useExploreProducts';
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
  const { products, loading, failed, refreshing, loadMore, refresh } = useExploreProducts(selectedStores);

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

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* The photos are shaded at the top, so the icons must be light in both themes.
          The tab stays mounted, so only ask for that while Explore is the screen on show. */}
      {isFocused && products.length > 0 ? <StatusBar style="light" /> : null}
      <View style={[styles.filterWrap, { top: insets.top + 12 }]} pointerEvents="box-none">
        <Pressable
          style={[
            styles.filterButton,
            {
              backgroundColor: dark ? 'rgba(0,0,0,0.45)' : colors.surfaceRaised,
              borderColor: dark ? 'rgba(255,255,255,0.35)' : colors.border,
            },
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
