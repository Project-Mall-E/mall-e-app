// src/components/Logo.tsx
// Mall-E logo. Source SVGs live in assets/logo-*.svg; keep the shapes here in step with them.
import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Text } from './AppText';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useTheme } from '../context/ThemeContext';

type LogoProps = {
  /** 'mark' is the bag alone; 'wordmark' adds the name. */
  variant?: 'mark' | 'wordmark';
  /** Show the BETA badge (wordmark only). */
  beta?: boolean;
  /** Height in px. The Home header row is 40 px, so keep it at or under 40 there. Full-screen brand placements such as the sign-in screen may go larger. */
  height?: number;
};

/** The bag alone, with no label. `winking` closes one eye. */
export const LogoMark = ({ size, color, faceColor, winking = false }: { size: number; color: string; faceColor: string; winking?: boolean }) => (
  <Svg width={size} height={size} viewBox="0 0 64 64">
    <Path d="M21 26 V20 a11 11 0 0 1 22 0 V26" fill="none" stroke={color} strokeWidth={5} strokeLinecap="round" />
    <Rect x={8} y={24} width={48} height={36} rx={12} fill={color} />
    <Circle cx={24} cy={39} r={3.6} fill={faceColor} />
    {winking ? (
      <Path testID="logo-eye-wink" d="M36 40 Q40 36 44 40" fill="none" stroke={faceColor} strokeWidth={3} strokeLinecap="round" />
    ) : (
      <Circle testID="logo-eye-open" cx={40} cy={39} r={3.6} fill={faceColor} />
    )}
    <Path d="M23 47 Q32 55 41 47" fill="none" stroke={faceColor} strokeWidth={3.4} strokeLinecap="round" />
  </Svg>
);

const Logo = ({ variant = 'wordmark', beta = false, height = 32 }: LogoProps) => {
  const { colors } = useTheme();
  const showName = variant === 'wordmark';
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="Mall-E"
      style={[styles.row, { height }]}
    >
      <LogoMark size={height} color={colors.tabActive} faceColor={colors.primaryText} />
      {showName ? (
        <Text style={[styles.name, { color: colors.text, fontSize: height * 0.65 }]} importantForAccessibility="no">
          Mall-E
        </Text>
      ) : null}
      {showName && beta ? (
        <View style={[styles.badge, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.badgeText, { color: colors.textSecondary }]}>BETA</Text>
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  name: { fontWeight: '700', marginLeft: 6 },
  badge: { marginLeft: 6, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 10, borderWidth: 1 },
  badgeText: { fontSize: 10, fontWeight: '700', letterSpacing: 1 },
});

export default Logo;
