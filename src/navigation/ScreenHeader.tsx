// src/navigation/ScreenHeader.tsx
// One header pattern for the four tabs: a 28pt bold title, left-aligned on
// the shared 16pt gutter, with an optional control at the right edge.
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../components/AppText';
import { useTheme } from '../context/ThemeContext';

/** Left/right padding shared by tab titles and search bars. */
export const SCREEN_GUTTER = 16;
export const HEADER_TOP_PAD = 8;
export const HEADER_TITLE_ROW_HEIGHT = 40;

type Props = {
  title: string;
  right?: React.ReactNode;
};

const ScreenHeader = ({ title, right }: Props) => {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
        {title}
      </Text>
      {right ? <View>{right}</View> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: HEADER_TITLE_ROW_HEIGHT,
    paddingTop: HEADER_TOP_PAD,
    paddingHorizontal: SCREEN_GUTTER,
  },
  title: { fontSize: 28, fontWeight: '700' },
});

export default ScreenHeader;
