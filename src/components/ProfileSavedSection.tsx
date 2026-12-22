// src/components/ProfileSavedSection.tsx
import React, { useState, useCallback, useEffect } from 'react';
import {
  View,
  StyleSheet,
  Pressable,
  ScrollView,
  Alert,
  BackHandler,
} from 'react-native';
import { Text } from './AppText';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import CreateListModal from './CreateListModal';
import EmptyState from './EmptyState';
import ProductGrid from './ProductGrid';
import { useUser } from '../context/UserContext';
import { useTheme } from '../context/ThemeContext';
import { RootStackParamList, Product } from '../types';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

export type ProfileSavedContentTab = 'favorites' | 'lists';

type Props = {
  contentTab: ProfileSavedContentTab;
  /** False while the pager shows a different pane; this one stays mounted off screen. */
  paneVisible?: boolean;
};

/** Space so last grid rows stay above the floating Done pill. */
const DONE_SCROLL_INSET = 88;

export default function ProfileSavedSection({ contentTab, paneVisible = true }: Props) {
  const navigation = useNavigation<NavigationProp>();
  const { favorites, lists, createList, deleteList, toggleFavorite, removeFromList } = useUser();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const s = makeStyles(colors);
  const [selectedList, setSelectedList] = useState<string | null>(null);
  const [showNewListModal, setShowNewListModal] = useState(false);
  const [removeEditMode, setRemoveEditMode] = useState(false);

  useEffect(() => {
    setSelectedList(null);
    setRemoveEditMode(false);
  }, [contentTab]);

  const handleProductPress = useCallback(
    (product: Product) => {
      navigation.navigate('ProductDetail', { product });
    },
    [navigation],
  );

  const handleRemoveFromList = useCallback(
    (product: Product) => {
      if (!selectedList) return;
      removeFromList(selectedList, product);
      // The last removal ends edit mode, so a product added later does not start in it.
      if (lists.find(l => l.id === selectedList)?.products.length === 1) setRemoveEditMode(false);
    },
    [selectedList, lists, removeFromList],
  );

  const closeList = useCallback(() => {
    setSelectedList(null);
    setRemoveEditMode(false);
  }, []);

  // Android Back closes the open list. Only while the list is on screen, so Back elsewhere is untouched.
  const listOnScreen =
    contentTab === 'lists' && paneVisible && lists.some(l => l.id === selectedList);
  useFocusEffect(
    useCallback(() => {
      if (!listOnScreen) return;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        closeList();
        return true;
      });
      return () => sub.remove();
    }, [listOnScreen, closeList]),
  );

  const goToExplore = useCallback(() => {
    navigation.navigate('MainTabs', { screen: 'Explore' });
  }, [navigation]);

  const handleDeleteList = (listId: string, listName: string) => {
    Alert.alert('Delete List', `Are you sure you want to delete "${listName}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          deleteList(listId);
          if (selectedList === listId) closeList();
        },
      },
    ]);
  };

  const donePill = (label: string) => (
    <View
      pointerEvents="box-none"
      style={[s.doneFabWrap, { bottom: Math.max(insets.bottom, 12) + 8 }]}
    >
      <Pressable
        onPress={() => setRemoveEditMode(false)}
        style={({ pressed }) => [
          s.doneFab,
          {
            backgroundColor: colors.tabActive,
            opacity: pressed ? 0.88 : 1,
          },
        ]}
        accessibilityRole="button"
        accessibilityLabel={label}
      >
        <Text style={[s.doneFabLabel, { color: colors.primaryText }]}>Done</Text>
      </Pressable>
    </View>
  );

  if (contentTab === 'favorites') {
    return (
      <View style={s.screen}>
        <ProductGrid
          products={favorites}
          onProductPress={handleProductPress}
          numColumns={3}
          cardVariant="imageOnly"
          removeEditMode={removeEditMode}
          onRemoveEditModeChange={setRemoveEditMode}
          onRemove={toggleFavorite}
          removeLabel="Remove from favorites"
          contentPaddingBottom={
            removeEditMode && favorites.length > 0 ? DONE_SCROLL_INSET : undefined
          }
          emptyComponent={
            <EmptyState
              icon="heart-outline"
              title="No favorites yet"
              hint="Tap the heart on a product to save it here."
              actionLabel="Browse products"
              onAction={goToExplore}
            />
          }
        />
        {removeEditMode ? donePill('Done editing favorites') : null}
      </View>
    );
  }

  if (selectedList) {
    const list = lists.find(l => l.id === selectedList);
    if (!list) return null;
    return (
      <View style={s.listView}>
        <View style={s.listHeader}>
          <Pressable
            onPress={closeList}
            style={s.backButton}
            accessibilityRole="button"
            accessibilityLabel="Back to lists"
          >
            <Ionicons name="arrow-back" size={24} color={colors.tabActive} />
          </Pressable>
          <View style={s.listHeaderText}>
            <Text style={[s.listTitle, { color: colors.text }]}>{list.name}</Text>
            <Text style={[s.listCount, { color: colors.textSecondary }]}>
              {list.products.length} item{list.products.length !== 1 ? 's' : ''}
            </Text>
          </View>
          <Pressable onPress={() => handleDeleteList(list.id, list.name)} style={s.deleteButton}>
            <Ionicons name="trash-outline" size={24} color={colors.error} />
          </Pressable>
        </View>
        <ProductGrid
          products={list.products}
          onProductPress={handleProductPress}
          removeEditMode={removeEditMode}
          onRemoveEditModeChange={setRemoveEditMode}
          onRemove={handleRemoveFromList}
          removeLabel="Remove from list"
          contentPaddingBottom={removeEditMode ? DONE_SCROLL_INSET : undefined}
          emptyComponent={
            <EmptyState
              icon="list-outline"
              title="This list is empty"
              hint="Add products to it from their detail page."
              actionLabel="Browse products"
              onAction={goToExplore}
            />
          }
        />
        {removeEditMode ? donePill('Done editing list') : null}
      </View>
    );
  }

  return (
    <>
      <ScrollView
        style={s.listsContainer}
        contentContainerStyle={s.listsContent}
        contentInsetAdjustmentBehavior="automatic"
      >
        <Pressable
          style={[s.createListButton, { borderColor: colors.tabActive }]}
          onPress={() => setShowNewListModal(true)}
        >
          <Ionicons name="add-circle-outline" size={32} color={colors.tabActive} />
          <Text style={s.createListText}>Create New List</Text>
        </Pressable>

        {lists.length === 0 ? (
          <EmptyState
            icon="list-outline"
            title="No lists yet"
            hint="Create lists to organize your favorite products."
          />
        ) : (
          <View style={s.listsGrid}>
            {lists.map(list => (
              <Pressable
                key={list.id}
                style={[s.listCard, { backgroundColor: colors.surface }]}
                onPress={() => setSelectedList(list.id)}
              >
                <View style={s.listCardHeader}>
                  <Ionicons name="list" size={24} color={colors.tabActive} />
                  <Text style={[s.listCardCount, { color: colors.text }]}>{list.products.length}</Text>
                </View>
                <Text style={[s.listCardName, { color: colors.text }]} numberOfLines={2}>
                  {list.name}
                </Text>
                <Text style={[s.listCardDate, { color: colors.textSecondary }]}>
                  {new Date(list.createdAt).toLocaleDateString()}
                </Text>
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>

      <CreateListModal
        visible={showNewListModal}
        onClose={() => setShowNewListModal(false)}
        onCreate={createList}
      />
    </>
  );
}

const makeStyles = (colors: ReturnType<typeof import('../context/ThemeContext').useTheme>['colors']) =>
  StyleSheet.create({
    screen: { flex: 1 },
    doneFabWrap: {
      position: 'absolute',
      left: 0,
      right: 0,
      alignItems: 'center',
      pointerEvents: 'box-none',
    },
    doneFab: {
      paddingVertical: 14,
      paddingHorizontal: 32,
      borderRadius: 24,
      borderCurve: 'continuous',
      alignItems: 'center',
      justifyContent: 'center',
      minWidth: 120,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.18,
      shadowRadius: 8,
      elevation: 6,
    },
    doneFabLabel: { fontSize: 17, fontWeight: '600' },
    listView: { flex: 1 },
    listHeader: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 12 },
    backButton: { padding: 4, marginRight: 12 },
    listHeaderText: { flex: 1 },
    listTitle: { fontSize: 20, fontWeight: '700' },
    listCount: { fontSize: 14, marginTop: 2 },
    deleteButton: { padding: 4 },
    listsContainer: { flex: 1, paddingHorizontal: 16 },
    listsContent: { flexGrow: 1, paddingTop: 16 },
    createListButton: {
      padding: 20,
      borderRadius: 12,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 16,
      borderWidth: 2,
      borderStyle: 'dashed',
    },
    createListText: { fontSize: 16, fontWeight: '600', color: colors.tabActive, marginLeft: 12 },
    listsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
    listCard: {
      width: '47%',
      padding: 16,
      borderRadius: 12,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.1,
      shadowRadius: 4,
      elevation: 2,
    },
    listCardHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: 12,
    },
    listCardCount: { fontSize: 18, fontWeight: '700' },
    listCardName: { fontSize: 16, fontWeight: '600', marginBottom: 8 },
    listCardDate: { fontSize: 12 },
  });
