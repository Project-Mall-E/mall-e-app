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
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 24, paddingHorizontal: 16 },
  title: { fontSize: 13, fontWeight: '600', marginBottom: 4 },
});
