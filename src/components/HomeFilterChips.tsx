import React, { memo, useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from './AppText';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { SearchFilters } from '../utils/searchFilters';
import { filterChips } from '../utils/filterChips';
import { FILTER_ROW_HEIGHT, HEADER_SIDE_PAD } from '../screens/homeHeaderMotion';

type Props = {
  filters: SearchFilters;
  onChange: (next: SearchFilters) => void;
  onReset: () => void;
  /** Nothing is changed and the followed stores are a default filter: show only their chip, without Reset. */
  followedOnly?: boolean;
};

/**
 * Shown when the filters are changed: Reset to my profile, then one chip per active filter (tap to remove).
 * With `followedOnly` it is one "Your shops" chip that shows all stores.
 */
const HomeFilterChips = memo(function HomeFilterChips({ filters, onChange, onReset, followedOnly = false }: Props) {
  const { colors } = useTheme();
  const chips = useMemo(() => {
    const all = filterChips(filters).map(c => ({ ...c, hint: `${c.label}, tap to remove` }));
    if (!followedOnly) return all;
    return all
      .filter(c => c.key === 'stores')
      .map(c => ({ ...c, label: 'Your shops', hint: 'Your shops, tap to show all stores' }));
  }, [filters, followedOnly]);

  return (
    <View testID="home-filter-chips" style={styles.row}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {followedOnly ? null : (
          <Pressable
            onPress={onReset}
            accessibilityRole="button"
            accessibilityLabel="Reset to my profile"
            style={[styles.reset, { borderColor: colors.tabActive }]}
          >
            <Ionicons name="refresh" size={16} color={colors.tabActive} />
            <Text style={[styles.text, { color: colors.tabActive }]}>Reset to my profile</Text>
          </Pressable>
        )}
        {chips.map(c => (
          <Pressable
            key={c.key}
            onPress={() => onChange(c.without(filters))}
            accessibilityRole="button"
            accessibilityLabel={c.hint}
            style={[styles.chip, { backgroundColor: colors.tabActive }]}
          >
            <Text style={[styles.text, { color: colors.primaryText }]}>{c.label}</Text>
            <Ionicons name="close" size={16} color={colors.primaryText} />
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
});

const styles = StyleSheet.create({
  row: { height: FILTER_ROW_HEIGHT, justifyContent: 'center' },
  chips: { gap: 8, alignItems: 'center', paddingHorizontal: HEADER_SIDE_PAD },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 18 },
  reset: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 4.5,
    borderRadius: 18,
    borderWidth: 1.5,
  },
  text: { fontSize: 14, fontWeight: '600' },
});

export default HomeFilterChips;
