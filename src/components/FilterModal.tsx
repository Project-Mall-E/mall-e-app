// src/components/FilterModal.tsx
import React, { useState } from 'react';
import {
  View,
  StyleSheet,
  Pressable,
  ScrollView,
  Modal,
  Switch,
} from 'react-native';
import { Text } from './AppText';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useUser } from '../context/UserContext';
import { useStores } from '../hooks/useStores';
import { useTheme } from '../context/ThemeContext';
import { formatStoreName } from '../utils/storeName';

interface FilterModalProps {
  visible: boolean;
  onClose: () => void;
  selectedStores: string[];
  onStoresChange: (stores: string[]) => void;
  showSubscribedOnly?: boolean;
}

const FilterModal: React.FC<FilterModalProps> = ({
  visible,
  onClose,
  selectedStores,
  onStoresChange,
  showSubscribedOnly = false,
}) => {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const s = makeStyles(colors);
  const { subscribedStores } = useUser();
  const { stores: allStores } = useStores();

  const [filterSubscribedOnly, setFilterSubscribedOnly] = useState(showSubscribedOnly);

  const displayStores = filterSubscribedOnly
    ? allStores.filter(store => subscribedStores.includes(store))
    : allStores;

  const isStoreSelected = (store: string) => {
    return selectedStores.length === 0 || selectedStores.includes(store);
  };

  const handleStoreToggle = (store: string) => {
    if (selectedStores.includes(store)) {
      const newSelection = selectedStores.filter(sel => sel !== store);
      onStoresChange(newSelection);
    } else {
      onStoresChange([...selectedStores, store]);
    }
  };

  const hasFilter = selectedStores.length > 0;

  const handleReset = () => {
    onStoresChange([]);
  };

  // Count every selected store, also ones the switch hides, so the count
  // agrees with the Apply label and the Explore badge.
  const matchCount = hasFilter ? selectedStores.length : displayStores.length;
  const hasHiddenSelection = selectedStores.some(store => !displayStores.includes(store));
  const countText = hasHiddenSelection
    ? `${matchCount} ${matchCount === 1 ? 'store' : 'stores'} selected`
    : `${matchCount} of ${displayStores.length} stores selected`;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={s.overlay}>
        <View style={s.container}>
          <View style={s.header}>
            <Text style={s.title}>Filter Stores</Text>
            <Pressable onPress={onClose} style={s.closeButton}>
              <Ionicons name="close" size={28} color={colors.text} />
            </Pressable>
          </View>

          {!showSubscribedOnly && (
            <View style={s.filterSection}>
              <View style={s.filterRow}>
                <Text style={s.filterLabel}>Subscribed stores only</Text>
                <Switch
                  value={filterSubscribedOnly}
                  onValueChange={setFilterSubscribedOnly}
                  trackColor={{ false: colors.border, true: colors.primary }}
                  thumbColor={filterSubscribedOnly ? colors.primaryText : colors.inverseText}
                />
              </View>
            </View>
          )}

          <View style={s.actionsRow}>
            <Text style={s.matchText}>
              {countText}
            </Text>
            <Pressable
              style={[s.actionButton, !hasFilter && s.actionButtonDisabled]}
              onPress={handleReset}
              disabled={!hasFilter}
              accessibilityRole="button"
              accessibilityLabel="Reset filter. Show all stores."
              accessibilityState={{ disabled: !hasFilter }}
            >
              <Text style={s.actionButtonText}>Reset</Text>
            </Pressable>
          </View>

          <ScrollView style={s.storesList}>
            {displayStores.map(store => {
              const isSelected = isStoreSelected(store);
              const isSubscribed = subscribedStores.includes(store);

              return (
                <Pressable
                  key={store}
                  style={s.storeItem}
                  onPress={() => handleStoreToggle(store)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: isSelected }}
                  accessibilityLabel={isSubscribed ? `${formatStoreName(store)}, following` : formatStoreName(store)}
                >
                  <View style={s.storeInfo}>
                    <View style={s.storeNameRow}>
                      <Text style={s.storeName}>{formatStoreName(store)}</Text>
                      {isSubscribed ? (
                        <Text style={s.followingLabel}>Following</Text>
                      ) : null}
                    </View>
                  </View>
                  <View style={[s.checkbox, isSelected && s.checkboxSelected]}>
                    {isSelected ? (
                      <Ionicons name="checkmark" size={18} color={colors.primaryText} />
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
          </ScrollView>

          <Pressable
            style={[s.applyButton, { marginBottom: 16 + insets.bottom }]}
            onPress={onClose}
          >
            <Text style={s.applyButtonText}>
              Apply {selectedStores.length > 0 ? `(${selectedStores.length})` : ''}
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
};

const makeStyles = (colors: ReturnType<typeof import('../context/ThemeContext').useTheme>['colors']) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      backgroundColor: 'rgba(0, 0, 0, 0.5)',
      justifyContent: 'flex-end',
    },
    container: {
      backgroundColor: colors.surfaceRaised,
      borderTopLeftRadius: 16,
      borderTopRightRadius: 16,
      borderCurve: 'continuous',
      maxHeight: '80%',
    },
    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingTop: 16,
      paddingBottom: 12,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    title: {
      fontSize: 20,
      fontWeight: '600',
      color: colors.text,
    },
    closeButton: {
      padding: 4,
    },
    filterSection: {
      paddingHorizontal: 16,
      paddingVertical: 16,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    filterRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    filterLabel: {
      fontSize: 16,
      fontWeight: '600',
      color: colors.text,
    },
    actionsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingVertical: 12,
      gap: 12,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    matchText: {
      fontSize: 14,
      color: colors.textSecondary,
    },
    actionButtonDisabled: {
      opacity: 0.4,
    },
    actionButton: {
      paddingHorizontal: 16,
      paddingVertical: 10,
      backgroundColor: colors.surface,
      borderRadius: 18,
      borderCurve: 'continuous',
      alignItems: 'center',
    },
    actionButtonText: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.primary,
    },
    storesList: {
      maxHeight: 400,
    },
    storeItem: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingVertical: 16,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    storeInfo: {
      flex: 1,
    },
    storeNameRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    storeName: {
      fontSize: 16,
      fontWeight: '600',
      color: colors.text,
    },
    followingLabel: {
      color: colors.primary,
      fontSize: 12,
      fontWeight: '600',
    },
    checkbox: {
      width: 24,
      height: 24,
      borderRadius: 12,
      borderCurve: 'continuous',
      borderWidth: 2,
      borderColor: colors.textTertiary,
      justifyContent: 'center',
      alignItems: 'center',
    },
    checkboxSelected: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    applyButton: {
      backgroundColor: colors.primary,
      marginHorizontal: 16,
      marginVertical: 16,
      paddingVertical: 14,
      borderRadius: 24,
      borderCurve: 'continuous',
      alignItems: 'center',
    },
    applyButtonText: {
      fontSize: 16,
      fontWeight: '600',
      color: colors.primaryText,
    },
  });

export default FilterModal;
