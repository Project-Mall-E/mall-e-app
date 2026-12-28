import React, { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './AppText';
import { useTheme } from '../context/ThemeContext';
import type { SearchFilters } from '../utils/searchFilters';
import { hasSizeFilter } from '../utils/sizeFilters';

type Props = {
  filters: SearchFilters;
  onChange: (next: SearchFilters) => void;
  /** For a list that already has side margins. */
  flush?: boolean;
};

/** With a size chosen: says whether products with no size information show, with a button to change it. */
const SizeNotice = memo(function SizeNotice({ filters, onChange, flush = false }: Props) {
  const { colors } = useTheme();
  if (!hasSizeFilter(filters)) return null;
  const included = filters.includeUnknownSizes;
  return (
    <View testID="size-notice" style={[styles.row, flush && styles.flush]}>
      <Text style={[styles.text, { color: colors.textSecondary }]}>
        {included ? 'Products with no size information are included.' : 'Products with no size information are hidden.'}
      </Text>
      <Pressable
        onPress={() => onChange({ ...filters, includeUnknownSizes: !included })}
        accessibilityRole="button"
        accessibilityLabel={included ? 'Hide products with no size information' : 'Include products with no size information'}
        hitSlop={8}
      >
        <Text style={[styles.button, { color: colors.tabActive }]}>{included ? 'Hide them' : 'Include them'}</Text>
      </Pressable>
    </View>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 6 },
  flush: { paddingHorizontal: 0 },
  text: { fontSize: 14, flexShrink: 1 },
  button: { fontSize: 14, fontWeight: '600' },
});

export default SizeNotice;
