import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from './AppText';
import { useTheme } from '../context/ThemeContext';
import { HEADER_SIDE_PAD, TABS_ROW_HEIGHT } from '../screens/homeHeaderMotion';

type Props<K extends string> = {
  tabs: readonly { key: K; label: string }[];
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
  underline: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 2 },
});

export default UnderlineTabs;
