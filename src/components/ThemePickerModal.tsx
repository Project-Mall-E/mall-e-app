import React from 'react';
import { Modal, View, Pressable, StyleSheet } from 'react-native';
import { Text } from './AppText';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { ThemePreference, THEME_PREFERENCES } from '../lib/themePreference';

export const THEME_LABELS: Record<ThemePreference, string> = {
  system: 'System',
  light: 'Light',
  dark: 'Dark',
};

interface Props {
  visible: boolean;
  onClose: () => void;
}

export default function ThemePickerModal({ visible, onClose }: Props) {
  const { colors, themePreference, setThemePreference } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close theme picker"
        />
        <View style={[styles.card, { backgroundColor: colors.surfaceRaised }]}>
          <Text style={[styles.title, { color: colors.text }]}>Theme</Text>
          {THEME_PREFERENCES.map(option => {
            const selected = option === themePreference;
            return (
              <Pressable
                key={option}
                style={styles.option}
                onPress={() => {
                  setThemePreference(option);
                  onClose();
                }}
                accessibilityRole="radio"
                accessibilityLabel={THEME_LABELS[option]}
                accessibilityState={{ selected }}
              >
                <Text style={[styles.optionText, { color: colors.text }]}>{THEME_LABELS[option]}</Text>
                {selected ? <Ionicons name="checkmark" size={22} color={colors.tabActive} /> : null}
              </Pressable>
            );
          })}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: 32 },
  card: { borderRadius: 16, paddingVertical: 8 },
  title: { fontSize: 17, fontWeight: '700', paddingHorizontal: 20, paddingVertical: 12 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
    paddingHorizontal: 20,
  },
  optionText: { fontSize: 16 },
});
