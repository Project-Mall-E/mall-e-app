// src/components/FilterModal.tsx
import React, { useState } from 'react';
import {
  View,
  StyleSheet,
  Pressable,
  ScrollView,
  Switch,
} from 'react-native';
import { Text } from './AppText';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Sheet } from './Dialog';
import { PrimaryButton } from './Form';
import { useSubscribedStores } from '../context/UserContext';
import { useStores } from '../hooks/useStores';
import { useTheme } from '../context/ThemeContext';
import { formatStoreName } from '../utils/storeName';
import { compareStores } from '../utils/groupStoresByLetter';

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
  const subscribedStores = useSubscribedStores();
  const { stores: allStores } = useStores();

  const [filterSubscribedOnly, setFilterSubscribedOnly] = useState(showSubscribedOnly);

  const displayStores = (filterSubscribedOnly
    ? allStores.filter(store => subscribedStores.includes(store))
    : [...allStores]
  ).sort((a, b) =>
    compareStores(
      { name: a, display: formatStoreName(a) },
      { name: b, display: formatStoreName(b) },
    ),
  );

  const isStoreSelected = (store: string) => {
    return selectedStores.length === 0 || selectedStores.includes(store);
  };

  // An empty selection means every store, so a tap starts from the full list.
  const handleStoreToggle = (store: string) => {
    const current = selectedStores.length === 0 ? allStores : selectedStores;
    const next = current.includes(store)
      ? current.filter(sel => sel !== store)
      : [...current, store];
    // Every store checked is the same as no filter.
    onStoresChange(allStores.every(name => next.includes(name)) ? [] : next);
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
    <Sheet visible={visible} title="Filter Stores" onClose={onClose}>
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

          <View style={[s.apply, { marginBottom: 16 + insets.bottom }]}>
            <PrimaryButton
              label={selectedStores.length > 0 ? `Apply (${selectedStores.length})` : 'Apply'}
              onPress={onClose}
            />
          </View>
    </Sheet>
  );
};

const makeStyles = (colors: ReturnType<typeof import('../context/ThemeContext').useTheme>['colors']) =>
  StyleSheet.create({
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
      borderWidth: 1,
      borderColor: colors.border,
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
      flexGrow: 0,
      flexShrink: 1,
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
    apply: {
      paddingHorizontal: 16,
      paddingTop: 16,
    },
  });

export default FilterModal;
