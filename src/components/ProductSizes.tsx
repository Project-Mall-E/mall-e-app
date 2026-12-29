import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from './AppText';
import { useTheme } from '../context/ThemeContext';
import { useProductSizes } from '../hooks/useProductSizes';
import { useSavedSizes } from '../hooks/useSavedSizes';
import { formatStoreName } from '../utils/storeName';
import { isYourSize, sizeRangeLabels, sortSizes } from '../utils/sizes';
import { FEED } from './feedLayout';

type Props = { itemLink: string; store: string; tags?: string[] };

const NO_TAGS: string[] = [];

/**
 * A label line and one row that scrolls sideways. Both keep their height while the sizes load, when
 * there are none and when the read failed, so the content below does not move.
 */
export default function ProductSizes({ itemLink, store, tags = NO_TAGS }: Props) {
  const { colors } = useTheme();
  const { loading, failed, sizes, ranges, retry } = useProductSizes(itemLink);
  const saved = useSavedSizes(tags);
  const rangeText = sizeRangeLabels(ranges).join(', ');
  const storeName = formatStoreName(store) || 'the store';

  return (
    <View style={styles.section}>
      <Text style={[styles.label, { color: colors.textSecondary }]} numberOfLines={1}>
        {rangeText ? `Sizes: ${rangeText}` : 'Sizes'}
      </Text>
      {failed ? (
        <View style={styles.row}>
          <View style={[styles.chip, styles.message]} accessibilityRole="alert">
            <Text style={[styles.chipText, { color: colors.textSecondary }]} numberOfLines={1}>
              Could not load sizes.
            </Text>
          </View>
          <Pressable
            onPress={retry}
            style={({ pressed }) => [styles.chip, { borderColor: colors.border }, pressed && styles.pressed]}
            // The chip is 36 high, and a touch target needs 48.
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Retry loading sizes"
          >
            <Text style={[styles.chipText, { color: colors.primary }]}>Retry</Text>
          </Pressable>
        </View>
      ) : sizes.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
          {sortSizes(sizes).map((size, index) => {
            const soldOut = size.in_stock === false;
            const yours = isYourSize(size, saved);
            const spoken = [`Size ${size.label}`, soldOut && 'sold out', yours && 'your size'];
            return (
              <View
                key={`${size.label}-${index}`}
                accessible
                accessibilityLabel={spoken.filter(Boolean).join(', ')}
                style={[
                  styles.chip,
                  { borderColor: yours ? colors.tabActive : colors.border },
                  soldOut && [styles.soldOut, { backgroundColor: colors.surface }],
                  yours && { backgroundColor: colors.accentMuted },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: soldOut ? colors.textTertiary : yours ? colors.tabActive : colors.text },
                    soldOut && styles.struck,
                  ]}
                >
                  {yours ? `${size.label} · Your size` : size.label}
                </Text>
              </View>
            );
          })}
        </ScrollView>
      ) : (
        <View style={styles.row}>
          {/* While loading the line is there, unseen, to hold the row's height. */}
          <View
            style={[styles.chip, styles.message, loading && styles.unseen]}
            accessibilityElementsHidden={loading}
            importantForAccessibility={loading ? 'no-hide-descendants' : 'auto'}
          >
            <Text style={[styles.chipText, { color: colors.text }]} numberOfLines={1}>
              {`See sizes at ${storeName}`}
            </Text>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginTop: FEED.sidePad,
    gap: 8,
  },
  label: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
  },
  row: {
    flexDirection: 'row',
    gap: 8,
  },
  chip: {
    minWidth: 44,
    minHeight: 36,
    paddingHorizontal: 12,
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 8,
    borderCurve: 'continuous',
  },
  // The line with no sizes looks like text, not like a size.
  message: {
    paddingHorizontal: 0,
    borderColor: 'transparent',
    flexShrink: 1,
  },
  unseen: { opacity: 0 },
  pressed: { opacity: 0.7 },
  soldOut: { borderStyle: 'dashed' },
  chipText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
  },
  struck: { textDecorationLine: 'line-through' },
});
