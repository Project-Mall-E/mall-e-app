import React, { memo } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './AppText';
import { useTheme } from '../context/ThemeContext';
import type { SearchFilters } from '../utils/searchFilters';
import { hasSizeFilter } from '../utils/sizeFilters';
import { fitHasSizes } from '../utils/profileFit';

type Props = {
  filters: SearchFilters;
  onChange: (next: SearchFilters) => void;
};

/** True while the profile has sizes and the user has not picked sizes of their own. */
export function showsProfileChip(f: SearchFilters): boolean {
  return f.fit !== null && fitHasSizes(f.fit) && !hasSizeFilter(f);
}

/** "Your sizes": says that the feed uses the saved sizes. One tap shows all sizes, and one brings them back. */
const ProfileChip = memo(function ProfileChip({ filters, onChange }: Props) {
  const { colors } = useTheme();
  if (!showsProfileChip(filters)) return null;
  const fit = filters.fit!;
  const on = !fit.allSizes;
  const color = on ? colors.primaryText : colors.tabActive;
  return (
    <Pressable
      testID="profile-chip"
      onPress={() => onChange({ ...filters, fit: { ...fit, allSizes: on } })}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
      accessibilityLabel={on ? 'Your sizes, tap to show all sizes' : 'All sizes shown, tap to show your sizes'}
      style={[styles.chip, { borderColor: colors.tabActive }, on && { backgroundColor: colors.tabActive }]}
    >
      <Text style={[styles.text, { color }]}>{on ? 'Your sizes' : 'All sizes'}</Text>
      <Ionicons name={on ? 'close' : 'add'} size={16} color={color} />
    </Pressable>
  );
});

const styles = StyleSheet.create({
  chip: {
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

export default ProfileChip;
