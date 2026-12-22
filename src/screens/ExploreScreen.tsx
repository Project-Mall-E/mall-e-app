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
import { useProducts } from '../hooks/useProducts';
import { spreadByStore } from '../utils/discoveryFeed';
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
  const { products } = useProducts();
  const { colors, dark } = useTheme();
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();

  const [showFilter, setShowFilter] = useState(false);
  const [selectedStores, setSelectedStores] = useState<string[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [shuffleKey, setShuffleKey] = useState(0);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    setShuffleKey(k => k + 1);
    setSelectedStores([]);
    setTimeout(() => setRefreshing(false), 500);
  }, []);

  const handleTagPress = useCallback((_tag: string) => {
    navigate('MainTabs', { screen: 'Search' });
  }, [navigate]);

  const handleProductPress = useCallback((product: Product) => {
    navigate('ProductDetail', { product });
  }, [navigate]);

  // Spread after the store filter so a filtered list still obeys the run limit.
  // shuffleKey only forces a new order on refresh; the order itself is random.
  const displayProducts = useMemo(() => {
    const pool = selectedStores.length === 0 ? products : products.filter(p => selectedStores.includes(p.store));
    return spreadByStore(pool);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products, selectedStores, shuffleKey]);

  const filterIconColor =
    selectedStores.length > 0 ? colors.primaryText : dark ? colors.inverseText : colors.text;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* The photos are shaded at the top, so the icons must be light in both themes.
          The tab stays mounted, so only ask for that while Explore is the screen on show. */}
      {isFocused && displayProducts.length > 0 ? <StatusBar style="light" /> : null}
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
        <ProductFeed
          products={displayProducts}
          onProductPress={handleProductPress}
          onTagPress={handleTagPress}
          onRefresh={handleRefresh}
          refreshing={refreshing}
        />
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
