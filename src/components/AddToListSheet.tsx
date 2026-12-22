import React, { useState } from 'react';
import { View, StyleSheet, Pressable, ScrollView, Modal } from 'react-native';
import { Text } from './AppText';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';
import CreateListModal from './CreateListModal';
import EmptyState from './EmptyState';
import { useUser } from '../context/UserContext';
import { useTheme } from '../context/ThemeContext';
import { Product } from '../types';

type Props = {
  product: Product;
  visible: boolean;
  onClose: () => void;
};

/** Bottom sheet on the product page that saves the product to a list. */
export default function AddToListSheet({ product, visible, onClose }: Props) {
  const { lists, createList, addToList } = useUser();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [showCreate, setShowCreate] = useState(false);

  const addAndConfirm = (listId: string, listName: string) => {
    addToList(listId, product);
    onClose();
    Toast.show({ type: 'success', text1: `Added to ${listName}`, position: 'bottom' });
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View
          style={[styles.sheet, { backgroundColor: colors.surfaceRaised, paddingBottom: insets.bottom }]}
        >
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <Text style={[styles.title, { color: colors.text }]}>Add to List</Text>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close">
              <Ionicons name="close" size={28} color={colors.text} />
            </Pressable>
          </View>

          {lists.length === 0 ? (
            <ScrollView>
              <EmptyState
                icon="list-outline"
                title="No lists yet"
                hint="Create a list to save this product."
                actionLabel="Create list"
                onAction={() => setShowCreate(true)}
              />
            </ScrollView>
          ) : (
            <ScrollView style={styles.lists}>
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
                      <Ionicons name="list" size={24} color={colors.tabActive} />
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
        </View>
      </View>

      <CreateListModal
        visible={showCreate}
        onClose={() => setShowCreate(false)}
        onCreate={name => addAndConfirm(createList(name), name)}
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderCurve: 'continuous',
    paddingTop: 20,
    maxHeight: '70%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
  },
  title: { fontSize: 20, fontWeight: '700' },
  lists: { padding: 20 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 16,
    borderBottomWidth: 1,
  },
  rowContent: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowName: { flexShrink: 1, fontSize: 16, fontWeight: '600' },
  rowStatus: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  addedText: { fontSize: 14 },
});
