import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from './AppText';
import { useTheme } from '../context/ThemeContext';
import { HEADER_SIDE_PAD, TABS_ROW_HEIGHT } from '../screens/homeHeaderMotion';

type Props<K extends string> = {
  /** `badge` shows a dot after the label and is read out as its text. */
  tabs: readonly { key: K; label: string; badge?: string }[];
  selected: K;
  onSelect: (key: K) => void;
  testIDPrefix: string;
};

/** Text tabs with a violet underline under the selected one. They scroll sideways if large text does not fit. */
function UnderlineTabs<K extends string>({ tabs, selected, onSelect, testIDPrefix }: Props<K>) {
  const { colors } = useTheme();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      accessibilityRole="tablist"
      style={styles.scroll}
      contentContainerStyle={styles.row}
    >
      {tabs.map(tab => {
        const active = tab.key === selected;
        return (
          <Pressable
            key={tab.key}
            onPress={() => onSelect(tab.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            // Android keeps the old label when it is taken away, so there is always one.
            accessibilityLabel={tab.badge ? `${tab.label}, ${tab.badge}` : tab.label}
            style={styles.tab}
          >
            <Text
              numberOfLines={1}
              // The row has a fixed height, so the labels stop growing before they would be clipped.
              maxFontSizeMultiplier={2}
              style={[styles.label, active ? styles.labelActive : null, { color: active ? colors.text : colors.textSecondary }]}
            >
              {tab.label}
            </Text>
            {tab.badge ? (
              <View testID={`${testIDPrefix}-badge-${tab.key}`} style={[styles.badge, { backgroundColor: colors.tabActive }]} />
            ) : null}
            {active ? (
              <View testID={`${testIDPrefix}-underline-${tab.key}`} style={[styles.underline, { backgroundColor: colors.primary }]} />
            ) : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { height: TABS_ROW_HEIGHT, flexGrow: 0 },
  row: { paddingHorizontal: HEADER_SIDE_PAD, gap: 24 },
  tab: { justifyContent: 'center', alignItems: 'center', minWidth: 44, height: TABS_ROW_HEIGHT },
  label: { fontSize: 15, fontWeight: '500' },
  labelActive: { fontWeight: '600' },
  badge: { position: 'absolute', top: 10, right: -10, width: 8, height: 8, borderRadius: 4 },
  underline: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 2 },
});

export default UnderlineTabs;
