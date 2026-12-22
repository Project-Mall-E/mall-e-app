// The look of every Follow button: violet when you can follow, outlined once you do.
import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Text } from './AppText';
import { useTheme } from '../context/ThemeContext';

type Props = {
  following: boolean;
  /** Text and outline color for a pill drawn on a photo or beside colored text. No fill then. */
  color?: string;
};

export default function FollowPill({ following, color }: Props) {
  const { colors } = useTheme();
  const filled = !following && color === undefined;
  const border = color ?? (following ? colors.border : colors.primary);

  return (
    <View style={[styles.pill, { borderColor: border, backgroundColor: filled ? colors.primary : 'transparent' }]}>
      <Text style={[styles.text, { color: color ?? (filled ? colors.primaryText : colors.text) }]}>
        {following ? 'Following' : 'Follow'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    minWidth: 96,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
  },
  text: { fontSize: 14, fontWeight: '600' },
});
