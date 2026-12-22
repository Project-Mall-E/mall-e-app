import React, { memo, useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from './AppText';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { SearchFilters } from '../utils/searchFilters';
import { filterChips } from '../utils/filterChips';
import { CHIPS_ROW_HEIGHT } from '../screens/homeHeaderMotion';

type Props = {
  filters: SearchFilters;
  /** True when the filters differ from the profile defaults. */
  modified: boolean;
  panelOpen: boolean;
  onChange: (next: SearchFilters) => void;
  onReset: () => void;
  onTogglePanel: () => void;
};

/** A fixed Filters button and Reset to my profile (when changed), then one scrolling chip per active filter (tap to remove). */
const HomeFilterChips = memo(function HomeFilterChips({
  filters,
  modified,
  panelOpen,
  onChange,
  onReset,
  onTogglePanel,
}: Props) {
  const { colors } = useTheme();
  const chips = useMemo(() => filterChips(filters), [filters]);

  const filtersPressed = panelOpen;
  return (
    <View testID="home-filter-chips" style={styles.row}>
      <Pressable
        onPress={onTogglePanel}
        accessibilityRole="button"
        accessibilityLabel="Filters"
        accessibilityState={{ expanded: filtersPressed }}
        style={[styles.chip, { backgroundColor: filtersPressed ? colors.tabActive : colors.surface }]}
      >
        <Ionicons name="options-outline" size={16} color={filtersPressed ? colors.primaryText : colors.text} />
        <Text style={[styles.text, { color: filtersPressed ? colors.primaryText : colors.text }]}>Filters</Text>
      </Pressable>
      {modified ? (
        <Pressable
          onPress={onReset}
          accessibilityRole="button"
          accessibilityLabel="Reset to my profile"
          style={[styles.reset, { borderColor: colors.tabActive }]}
        >
          <Ionicons name="refresh" size={16} color={colors.tabActive} />
          <Text style={[styles.text, { color: colors.tabActive }]}>Reset to my profile</Text>
        </Pressable>
      ) : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} style={styles.scroll}>
        {chips.map(c => (
          <Pressable
            key={c.key}
            onPress={() => onChange(c.without(filters))}
            accessibilityRole="button"
            accessibilityLabel={`${c.label}, tap to remove`}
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
  row: { flexDirection: 'row', paddingLeft: 16, gap: 8, alignItems: 'center', height: CHIPS_ROW_HEIGHT },
  scroll: { flex: 1 },
  chips: { gap: 8, alignItems: 'center', paddingRight: 16 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20 },
  reset: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1.5,
  },
  text: { fontSize: 14, fontWeight: '700' },
});

export default HomeFilterChips;
