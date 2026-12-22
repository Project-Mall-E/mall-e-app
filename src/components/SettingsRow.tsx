import React from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { Text } from './AppText';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';

interface Props {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  value?: string;
  /** Shows a chevron. Rows with no onPress and no chevron are read only. */
  chevron?: boolean;
  destructive?: boolean;
  onPress?: () => void;
  disabled?: boolean;
  testID?: string;
}

export default function SettingsRow({
  icon,
  label,
  value,
  chevron,
  destructive,
  onPress,
  disabled,
  testID,
}: Props) {
  const { colors } = useTheme();
  const tint = destructive ? colors.error : colors.text;
  const content = (
    <>
      <Ionicons name={icon} size={22} color={tint} />
      <Text style={[styles.label, !value && styles.fill, { color: tint }]}>{label}</Text>
      {value ? (
        <Text style={[styles.value, { color: colors.textSecondary }]} numberOfLines={3}>
          {value}
        </Text>
      ) : null}
      {chevron ? <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} /> : null}
    </>
  );

  if (!onPress) {
    return (
      <View
        style={[styles.row, { borderBottomColor: colors.border }]}
        accessible
        accessibilityLabel={value ? `${label}, ${value}` : label}
        testID={testID}
      >
        {content}
      </View>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.row,
        { borderBottomColor: colors.border },
        pressed && { backgroundColor: colors.surface },
        disabled && styles.disabled,
      ]}
      accessibilityRole="button"
      accessibilityLabel={value ? `${label}, ${value}` : label}
      accessibilityState={{ disabled: !!disabled }}
      testID={testID}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  label: { flexShrink: 1, fontSize: 16 },
  fill: { flex: 1 },
  // Takes what the label leaves, so a long value wraps and is not cut.
  value: { flex: 1, fontSize: 15, textAlign: 'right' },
  disabled: { opacity: 0.5 },
});
