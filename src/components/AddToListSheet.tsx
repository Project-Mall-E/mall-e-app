import React, { useState } from 'react';
import { View, StyleSheet, Pressable, ScrollView } from 'react-native';
import { Text } from './AppText';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';
import CreateListModal from './CreateListModal';
import { Sheet } from './Dialog';
import EmptyState from './EmptyState';
import { useUserActions, useUserSelector } from '../context/UserContext';
import { useTheme } from '../context/ThemeContext';
import { Product } from '../types';

type Props = {
  product: Product;
  visible: boolean;
  onClose: () => void;
};

/** Bottom sheet on the product page that saves the product to a list. */
export default function AddToListSheet({ product, visible, onClose }: Props) {
  const lists = useUserSelector((values) => values.lists);
  const { createList, addToList } = useUserActions();
  const { colors } = useTheme();
  const [showCreate, setShowCreate] = useState(false);
  const insets = useSafeAreaInsets();

  const addAndConfirm = (listId: string, listName: string) => {
    addToList(listId, product);
    onClose();
    Toast.show({ type: 'success', text1: `Added to ${listName}`, position: 'bottom' });
  };

  return (
    <Sheet visible={visible} title="Add to List" onClose={onClose}>
          {lists.length === 0 ? (
            <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom }}>
              <EmptyState
                icon="list-outline"
                title="No lists yet"
                hint="Create a list to save this product."
                actionLabel="Create list"
                onAction={() => setShowCreate(true)}
              />
            </ScrollView>
          ) : (
            <ScrollView style={styles.lists} contentContainerStyle={{ paddingBottom: insets.bottom + 12 }}>
              {lists.map(list => {
                const added = list.products.some(p => p.item_link === product.item_link);
                return (
                  <Pressable
                    key={list.id}
                    style={[styles.row, { borderBottomColor: colors.border }]}
                    onPress={() => addAndConfirm(list.id, list.name)}
                    disabled={added}
                    accessibilityRole="button"
                    accessibilityLabel={added ? `${list.name}, already added` : `Add to ${list.name}`}
                    accessibilityState={{ disabled: added, selected: added }}
                  >
                    <View style={styles.rowContent}>
                      <Ionicons name="list" size={22} color={colors.text} />
                      <Text style={[styles.rowName, { color: colors.text }]} numberOfLines={2}>
                        {list.name}
                      </Text>
                    </View>
                    <View style={styles.rowStatus}>
                      {added ? (
                        <Text style={[styles.addedText, { color: colors.textSecondary }]}>Added</Text>
                      ) : null}
                      <Ionicons
                        name={added ? 'checkmark-circle' : 'add-circle-outline'}
                        size={24}
                        color={colors.tabActive}
                      />
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}

      <CreateListModal
        visible={showCreate}
        onClose={() => setShowCreate(false)}
        onCreate={name => addAndConfirm(createList(name), name)}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  lists: { flexGrow: 0, paddingHorizontal: 20 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    minHeight: 56,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowContent: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowName: { flexShrink: 1, fontSize: 16, fontWeight: '600' },
  rowStatus: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  addedText: { fontSize: 14 },
});
