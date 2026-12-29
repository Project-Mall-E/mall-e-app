import React, { memo } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from './AppText';
import { useTheme } from '../context/ThemeContext';
import { fewMatchesText } from '../utils/fewMatches';

type Props = {
  /** From `fewMatches`; null shows nothing. */
  known: number | null;
  onShowAll: () => void;
  style?: StyleProp<ViewStyle>;
};

/** Says that few products match the saved sizes, and offers all sizes. */
const FewMatchesNotice = memo(function FewMatchesNotice({ known, onShowAll, style }: Props) {
  const { colors } = useTheme();
  if (known === null) return null;
  return (
    <View testID="few-matches-notice" style={[styles.row, style]}>
      <Text style={[styles.text, { color: colors.textSecondary }]}>{fewMatchesText(known)}</Text>
      <Pressable onPress={onShowAll} accessibilityRole="button" accessibilityLabel="Show all sizes" hitSlop={8}>
        <Text style={[styles.button, { color: colors.tabActive }]}>Show all sizes</Text>
      </Pressable>
    </View>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, paddingVertical: 6 },
  text: { fontSize: 14, flexShrink: 1 },
  button: { fontSize: 14, fontWeight: '600' },
});

export default FewMatchesNotice;
