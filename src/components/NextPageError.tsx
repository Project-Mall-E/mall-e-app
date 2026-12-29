import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Text } from './AppText';
import { useTheme } from '../context/ThemeContext';

type Props = {
  onRetry: () => void;
  /** The retry is on its way: a spinner takes the button's place. */
  retrying: boolean;
};

/** Ends a feed whose next page did not load. The products above it stay. */
export default function NextPageError({ onRetry, retrying }: Props) {
  const { colors } = useTheme();
  return (
    <View testID="next-page-error" style={styles.wrap}>
      <Text style={[styles.text, { color: colors.textSecondary }]}>
        Could not load more products. Check your connection and try again.
      </Text>
      <View style={styles.action}>
        {retrying ? (
          <ActivityIndicator color={colors.tabActive} accessibilityLabel="Loading more" />
        ) : (
          <Pressable
            onPress={onRetry}
            style={[styles.button, { backgroundColor: colors.primary }]}
            accessibilityRole="button"
            accessibilityLabel="Retry"
          >
            <Text style={[styles.buttonText, { color: colors.primaryText }]}>Retry</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 12, paddingVertical: 24, paddingHorizontal: 32 },
  text: { fontSize: 14, lineHeight: 20, textAlign: 'center' },
  // The same height with the button and with the spinner, so the list does not move.
  action: { minHeight: 48, justifyContent: 'center' },
  button: { minHeight: 48, paddingHorizontal: 28, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: 16, fontWeight: '600' },
});
