// One store in a list: initial, name and Follow button, over a thin line.
import React from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { Text } from './AppText';
import FollowPill from './FollowPill';
import { useTheme } from '../context/ThemeContext';
import { FEED } from './feedLayout';

export const STORE_ROW_HEIGHT = 64;

type Props = {
  name: string;
  following: boolean;
  onToggle: () => void;
  /** Shows a "New" label after the name. */
  isNew?: boolean;
  /** Side margins; a list inside an already padded screen passes 0. */
  padLeft?: number;
  padRight?: number;
};

export default function StoreRow({ name, following, onToggle, isNew = false, padLeft = FEED.sidePad, padRight = FEED.sidePad }: Props) {
  const { colors } = useTheme();
  return (
    <View style={{ paddingLeft: padLeft, paddingRight: padRight }}>
      <View style={[styles.row, { borderBottomColor: colors.border }]}>
        <View style={[styles.avatar, { backgroundColor: colors.surface }]}>
          {/* The circle does not grow, so its letter must not either. */}
          <Text style={[styles.initial, { color: colors.text }]} maxFontSizeMultiplier={1.3}>
            {name.charAt(0).toUpperCase()}
          </Text>
        </View>
        <View style={styles.title}>
          <Text
            style={[styles.name, { color: colors.text }]}
            numberOfLines={1}
            accessibilityLabel={isNew ? `${name}, New` : undefined}
          >
            {name}
          </Text>
          {isNew ? (
            // The name already says "New" to a screen reader.
            <View
              style={[styles.newLabel, { backgroundColor: colors.accentMuted }]}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              {/* The row has a fixed height, so the label stops growing early. */}
              <Text style={[styles.newText, { color: colors.tabActive }]} maxFontSizeMultiplier={1.3}>
                New
              </Text>
            </View>
          ) : null}
        </View>
        <Pressable
          onPress={onToggle}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={following ? `Following ${name}. Tap to unfollow.` : `Follow ${name}`}
        >
          <FollowPill following={following} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    height: STORE_ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  initial: { fontSize: 16, fontWeight: '600' },
  title: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flexShrink: 1, fontSize: 16, fontWeight: '600' },
  newLabel: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 },
  newText: { fontSize: 12, fontWeight: '600' },
});
