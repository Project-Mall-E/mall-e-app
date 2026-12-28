import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './AppText';
import { useTheme } from '../context/ThemeContext';
import {
  FIELD_LABELS,
  optionLabel,
  SECTION_LABELS,
  sectionFields,
  sizeOptions,
  toggleSize,
  type Section,
  type SizePreferences,
} from '../utils/sizeProfile';

type Props = {
  sections: Section[];
  sizes: SizePreferences;
  onChange: (next: SizePreferences) => void;
};

/** The size ranges and sizes of each section, as chips that accept more than one value. */
export default function SizeFields({ sections, sizes, onChange }: Props) {
  const { colors } = useTheme();
  const cleared = sections.every((s) => Object.values(sizes[s] ?? {}).every((v) => v.length === 0));

  return (
    <View style={styles.all}>
      <Text style={[styles.note, { color: colors.textSecondary }]}>All fields are optional.</Text>
      {sections.map((section) => (
        <View key={section} style={styles.section}>
          <Text style={[styles.heading, { color: colors.text }]} accessibilityRole="header">
            {SECTION_LABELS[section]}
          </Text>
          {sectionFields(section).map((field) => (
            <View key={field} style={styles.field}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>{FIELD_LABELS[field]}</Text>
              <View style={styles.chips}>
                {sizeOptions(section, field, sizes[section] ?? {}).map((option) => {
                  const picked = !!sizes[section]?.[field]?.includes(option);
                  const label = optionLabel(field, option);
                  return (
                    <Pressable
                      key={option}
                      onPress={() => onChange(toggleSize(sizes, section, field, option))}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: picked }}
                      accessibilityLabel={`${SECTION_LABELS[section]} ${FIELD_LABELS[field]} ${label}`}
                      style={[
                        styles.chip,
                        { borderColor: picked ? colors.tabActive : colors.border },
                        picked && { backgroundColor: colors.accentMuted },
                      ]}
                    >
                      <Text style={[styles.chipText, { color: picked ? colors.tabActive : colors.text }]}>{label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ))}
        </View>
      ))}
      <Pressable
        onPress={() => onChange({})}
        disabled={cleared}
        style={[styles.clear, cleared && styles.off]}
        accessibilityRole="button"
        accessibilityLabel="Clear all sizes"
        accessibilityState={{ disabled: cleared }}
      >
        <Text style={[styles.clearText, { color: colors.tabActive }]}>Clear all sizes</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  all: { gap: 16 },
  note: { fontSize: 14 },
  section: { gap: 10 },
  heading: { fontSize: 17, fontWeight: '600' },
  field: { gap: 6 },
  label: { fontSize: 13, fontWeight: '600' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 8,
    borderCurve: 'continuous',
  },
  chipText: { fontSize: 14, fontWeight: '500' },
  clear: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  off: { opacity: 0.4 },
  clearText: { fontSize: 15, fontWeight: '600' },
});
