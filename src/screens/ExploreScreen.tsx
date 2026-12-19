// src/screens/ExploreScreen.tsx
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { View, StyleSheet, Pressable, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import ProductFeed from '../components/ProductFeed';
import FilterModal from '../components/FilterModal';
import { useProducts } from '../hooks/useProducts';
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

  const [showFilter, setShowFilter] = useState(false);
  const [selectedStores, setSelectedStores] = useState<string[]>([]);
  const [shuffledProducts, setShuffledProducts] = useState<Product[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const shuffleArray = (array: Product[]) => {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  };

  useEffect(() => { setShuffledProducts(shuffleArray(products)); }, [products]);

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    setShuffledProducts(shuffleArray(products));
    setSelectedStores([]);
    setTimeout(() => setRefreshing(false), 500);
  }, [products]);

  const handleTagPress = useCallback((_tag: string) => {
    navigate('MainTabs', { screen: 'Search' });
  }, [navigate]);

  const handleProductPress = useCallback((product: Product) => {
    navigate('ProductDetail', { product });
  }, [navigate]);

  const displayProducts = useMemo(() => {
    if (selectedStores.length === 0) return shuffledProducts;
    return shuffledProducts.filter(p => selectedStores.includes(p.store));
  }, [shuffledProducts, selectedStores]);

  const filterIconColor =
    selectedStores.length > 0 ? colors.inverseText : dark ? colors.inverseText : colors.text;

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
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
