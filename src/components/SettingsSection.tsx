import React, { ReactNode } from 'react';
import { View, StyleSheet } from 'react-native';
import { Text } from './AppText';
import { useTheme } from '../context/ThemeContext';

interface Props {
  title?: string;
  children: ReactNode;
}

export default function SettingsSection({ title, children }: Props) {
  const { colors } = useTheme();
  return (
    <View style={styles.wrap}>
      {title ? (
        <Text style={[styles.title, { color: colors.textSecondary }]} accessibilityRole="header">
          {title}
        </Text>
      ) : null}
      <View style={[styles.group, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 24, paddingHorizontal: 16 },
  title: {
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    marginBottom: 8,
    marginLeft: 12,
  },
  group: {
    borderRadius: 12,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
});
