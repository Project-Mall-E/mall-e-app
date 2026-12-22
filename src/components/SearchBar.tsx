import React from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { TextInput } from './AppText';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';

export const SEARCH_BAR_HEIGHT = 48;

type SearchBarProps = {
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
  /** Opens the keyboard as soon as the field shows. */
  autoFocus?: boolean;
};

/** The one search input used on Home and Search, so both look and behave the same. */
export default function SearchBar({ value, onChangeText, placeholder, autoFocus }: SearchBarProps) {
  const { colors, dark } = useTheme();
  const background = dark ? colors.surfaceRaised : colors.inputBg;

  return (
    <View style={[styles.container, { backgroundColor: background }]}>
      <Ionicons name="search" size={20} color={colors.textSecondary} style={styles.icon} />
      <TextInput
        style={[styles.input, { color: colors.inputText }]}
        placeholder={placeholder}
        value={value}
        autoFocus={autoFocus}
        onChangeText={onChangeText}
        placeholderTextColor={colors.textSecondary}
        returnKeyType="search"
        autoCapitalize="none"
        autoCorrect={false}
      />
      {value.trim() !== '' ? (
        <Pressable
          onPress={() => onChangeText('')}
          style={styles.clearButton}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Clear search"
        >
          <Ionicons name="close-circle" size={22} color={colors.textSecondary} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    height: SEARCH_BAR_HEIGHT,
    paddingHorizontal: 16,
    borderRadius: 24,
  },
  icon: { marginRight: 10 },
  input: {
    flex: 1,
    fontSize: 16,
    lineHeight: 22,
    paddingVertical: 0,
    margin: 0,
  },
  clearButton: { padding: 4 },
});
