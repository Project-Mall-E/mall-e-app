import React, { memo, useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from './AppText';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { SearchFilters } from '../utils/searchFilters';
import { filterChips } from '../utils/filterChips';
import ProfileChip, { showsProfileChip } from './ProfileChip';
import { FILTER_ROW_HEIGHT, HEADER_SIDE_PAD } from '../screens/homeHeaderMotion';

type Props = {
  filters: SearchFilters;
  onChange: (next: SearchFilters) => void;
  onReset: () => void;
  /** The filters are the ones the tab starts with: no Reset, and only the chips that name the defaults. */
  unchanged?: boolean;
  /** The followed stores are one of those defaults. */
  followedOnly?: boolean;
};

/**
 * Changed filters: Reset to my profile, then one chip per active filter (tap to remove). Unchanged: the
 * profile chip, and with `followedOnly` a "Your shops" chip that shows all stores.
 */
const HomeFilterChips = memo(function HomeFilterChips({ filters, onChange, onReset, unchanged = false, followedOnly = false }: Props) {
  const { colors } = useTheme();
  const chips = useMemo(() => {
    const all = filterChips(filters).map(c => ({ ...c, hint: `${c.label}, tap to remove` }));
    if (!unchanged) return all;
    // Without saved sizes, the sections are what shows that the profile is in use.
    const sections = filters.fit !== null && !showsProfileChip(filters);
    return all
      .filter(c => (c.key === 'stores' && followedOnly) || (c.key === 'gender' && sections))
      .map(c => (c.key === 'stores' ? { ...c, label: 'Your shops', hint: 'Your shops, tap to show all stores' } : c));
  }, [filters, unchanged, followedOnly]);

  return (
    <View testID="home-filter-chips" style={styles.row}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {unchanged ? null : (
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
        <ProfileChip filters={filters} onChange={onChange} />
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
