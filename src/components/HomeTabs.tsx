import React, { memo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from './AppText';
import { useTheme } from '../context/ThemeContext';
import { HOME_TABS, HomeTab } from '../utils/homeTabs';
import { HEADER_SIDE_PAD, TABS_ROW_HEIGHT } from '../screens/homeHeaderMotion';

type Props = {
  selected: HomeTab;
  onSelect: (tab: HomeTab) => void;
};

/** Text tabs with a violet underline under the selected one. They scroll sideways if large text does not fit. */
const HomeTabs = memo(function HomeTabs({ selected, onSelect }: Props) {
  const { colors } = useTheme();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="tablist"
      style={styles.scroll}
      contentContainerStyle={styles.row}
    >
      {HOME_TABS.map(tab => {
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
              style={[styles.label, active ? styles.labelActive : null, { color: active ? colors.text : colors.textSecondary }]}
            >
              {tab.label}
            </Text>
            {active ? (
              <View testID={`home-tab-underline-${tab.key}`} style={[styles.underline, { backgroundColor: colors.primary }]} />
            ) : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
});

const styles = StyleSheet.create({
  scroll: { height: TABS_ROW_HEIGHT, flexGrow: 0 },
  row: { paddingHorizontal: HEADER_SIDE_PAD, gap: 24 },
  tab: { justifyContent: 'center', alignItems: 'center', minWidth: 44, height: TABS_ROW_HEIGHT },
  label: { fontSize: 15, fontWeight: '500' },
  labelActive: { fontWeight: '600' },
  underline: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 2 },
});

export default HomeTabs;
