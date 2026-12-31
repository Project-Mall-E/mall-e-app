// src/components/ProfileSavedSection.tsx
import React, { useState, useCallback, useEffect } from 'react';
import {
  View,
  StyleSheet,
  Pressable,
  ScrollView,
  BackHandler,
  useWindowDimensions,
} from 'react-native';
import { Text } from './AppText';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import CreateListModal from './CreateListModal';
import { useConfirm } from './ConfirmDialog';
import { SecondaryButton } from './Form';
import { FEED } from './feedLayout';
import { getProductCardWidth } from './productCardLayout';
import EmptyState from './EmptyState';
import ProductGrid from './ProductGrid';
import ProductPhoto from './ProductPhoto';
import { useUser } from '../context/UserContext';
import { useTheme } from '../context/ThemeContext';
import { priceDropsFirst } from '../utils/priceDisplay';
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
  const { width: windowWidth } = useWindowDimensions();
  const cardWidth = getProductCardWidth(2, windowWidth);
  const { confirm, dialog } = useConfirm();
  const [selectedList, setSelectedList] = useState<string | null>(null);
  const [showNewListModal, setShowNewListModal] = useState(false);
  const [removeEditMode, setRemoveEditMode] = useState(false);

  useEffect(() => {
    setSelectedList(null);
    setRemoveEditMode(false);
  }, [contentTab]);

  // No favorites left (removed here or on another screen) ends edit mode, so a later one does not start in it.
  if (removeEditMode && contentTab === 'favorites' && favorites.length === 0) setRemoveEditMode(false);

  // The open list was deleted on another phone.
  if (selectedList && !lists.some(l => l.id === selectedList)) {
    setSelectedList(null);
    setRemoveEditMode(false);
  }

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
    confirm({
      title: 'Delete List',
      message: `Are you sure you want to delete "${listName}"?`,
      confirmText: 'Delete',
      onConfirm: () => {
        deleteList(listId);
        if (selectedList === listId) closeList();
      },
    });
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
            backgroundColor: colors.primary,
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
          products={priceDropsFirst(favorites)}
          onProductPress={handleProductPress}
          numColumns={3}
          cardVariant="imageOnly"
          removeEditMode={removeEditMode}
          onRemoveEditModeChange={setRemoveEditMode}
          onRemove={toggleFavorite}
          removeLabel="Remove from favorites"
          contentPaddingBottom={removeEditMode ? DONE_SCROLL_INSET : undefined}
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
            <Ionicons name="arrow-back" size={24} color={colors.text} />
          </Pressable>
          <View style={s.listHeaderText}>
            <Text style={[s.listTitle, { color: colors.text }]} numberOfLines={2}>
              {list.name}
            </Text>
            <Text style={[s.listCount, { color: colors.textSecondary }]}>
              {list.products.length} item{list.products.length !== 1 ? 's' : ''}
            </Text>
          </View>
          <Pressable
            onPress={() => handleDeleteList(list.id, list.name)}
            style={s.deleteButton}
            accessibilityRole="button"
            accessibilityLabel="Delete list"
          >
            <Ionicons name="trash-outline" size={24} color={colors.error} />
          </Pressable>
        </View>
        <ProductGrid
          products={priceDropsFirst(list.products)}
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
        {dialog}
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
        <SecondaryButton icon="add" label="Create New List" onPress={() => setShowNewListModal(true)} />

        {lists.length === 0 ? (
          <EmptyState
            icon="list-outline"
            title="No lists yet"
            hint="Create lists to organize your favorite products."
          />
        ) : (
          <View style={s.listsGrid}>
            {lists.map(list => {
              const first = list.products[0];
              return (
                <Pressable
                  key={list.id}
                  style={({ pressed }) => [{ width: cardWidth }, pressed && s.pressed]}
                  onPress={() => setSelectedList(list.id)}
                  accessibilityRole="button"
                >
                  <View style={[s.cover, { backgroundColor: colors.border }]}>
                    {first ? (
                      <ProductPhoto
                        link={first.item_image_link}
                        width={cardWidth}
                        style={StyleSheet.absoluteFill}
                        contentFit="cover"
                        contentPosition="top"
                        cachePolicy="memory-disk"
                      />
                    ) : (
                      <Ionicons name="list" size={24} color={colors.textTertiary} />
                    )}
                  </View>
                  <Text style={[s.listCardName, { color: colors.text }]} numberOfLines={1}>
                    {list.name}
                  </Text>
                  <Text style={[s.listCardDetail, { color: colors.textSecondary }]}>
                    {`${list.products.length} item${list.products.length !== 1 ? 's' : ''} · ${new Date(list.createdAt).toLocaleDateString()}`}
                  </Text>
                </Pressable>
              );
            })}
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

const s = StyleSheet.create({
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
  listHeader: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 16, paddingVertical: 8 },
  // The touch areas are pulled out so the icons sit on the side margins.
  backButton: { width: 44, height: 44, marginLeft: -10, alignItems: 'center', justifyContent: 'center' },
  listHeaderText: { flex: 1 },
  listTitle: { fontSize: 20, fontWeight: '600' },
  listCount: { fontSize: 13 },
  deleteButton: { width: 44, height: 44, marginRight: -10, alignItems: 'center', justifyContent: 'center' },
  listsContainer: { flex: 1 },
  listsContent: { flexGrow: 1, padding: FEED.sidePad },
  listsGrid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: FEED.columnGap, rowGap: FEED.groupGap, marginTop: 16 },
  cover: {
    aspectRatio: 4 / 5,
    borderRadius: FEED.radius,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.7 },
  listCardName: { fontSize: 15, fontWeight: '600', marginTop: FEED.textTopGap },
  listCardDetail: { fontSize: 13 },
});
