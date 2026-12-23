// A to Z list of every supported store, with search, a Following filter and a follow button.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  GestureResponderEvent,
  SectionList,
  StyleSheet,
  View,
} from 'react-native';
import { Text } from '../components/AppText';
import { SafeAreaView } from 'react-native-safe-area-context';
import EmptyState from '../components/EmptyState';
import SearchBar from '../components/SearchBar';
import StoreRow, { STORE_ROW_HEIGHT } from '../components/StoreRow';
import UnderlineTabs from '../components/UnderlineTabs';
import { useTheme } from '../context/ThemeContext';
import { useSubscribedStores, useUserActions } from '../context/UserContext';
import { markLabelsSeen, useNewStores } from '../hooks/useNewStores';
import { useStores } from '../hooks/useStores';
import { groupStoresByLetter, storeMatchesQuery, StoreEntry } from '../utils/groupStoresByLetter';

export const ROW_HEIGHT = STORE_ROW_HEIGHT;
export const HEADER_HEIGHT = 32;
/** The index shows only for a long list. */
export const INDEX_MIN_STORES = 20;
const INDEX_LETTER_HEIGHT = 18;
/** Room for the A to Z index at the right edge. */
const INDEX_GUTTER = 32;
const SKELETON_ROWS = 8;
const FILTER_TABS = [
  { key: 'all', label: 'All' },
  { key: 'following', label: 'Following' },
] as const;

type Filter = 'all' | 'following';

export default function StoresScreen() {
  const { colors } = useTheme();
  const s = makeStyles(colors);
  const subscribedStores = useSubscribedStores();
  const { toggleStoreSubscription } = useUserActions();
  const { stores, loading, error, refetch } = useStores();
  const { newStoreNames } = useNewStores();
  // The labels stay for this visit and are gone on the next one.
  useEffect(() => markLabelsSeen, []);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const listRef = useRef<SectionList<StoreEntry>>(null);

  const trimmed = query.trim();
  const sections = useMemo(() => {
    const all = groupStoresByLetter(stores);
    return all
      .map((section) => ({
        ...section,
        data: section.data.filter(
          (e) =>
            (filter === 'all' || subscribedStores.includes(e.name)) &&
            storeMatchesQuery(e.name, trimmed)
        ),
      }))
      .filter((section) => section.data.length > 0);
  }, [stores, filter, trimmed, subscribedStores]);

  const showIndex = stores.length >= INDEX_MIN_STORES && sections.length > 0;

  const jumpTo = (event: GestureResponderEvent) => {
    const i = Math.floor(event.nativeEvent.locationY / INDEX_LETTER_HEIGHT);
    const target = Math.max(0, Math.min(sections.length - 1, i));
    listRef.current?.scrollToLocation({
      sectionIndex: target,
      itemIndex: 0,
      viewOffset: HEADER_HEIGHT,
      animated: false,
    });
  };

  const getItemLayout = useMemo(() => {
    // Offsets for rows and headers of known height, so jumps land without measuring.
    const flat: { length: number; offset: number }[] = [];
    let offset = 0;
    sections.forEach((section) => {
      flat.push({ length: HEADER_HEIGHT, offset });
      offset += HEADER_HEIGHT;
      section.data.forEach(() => {
        flat.push({ length: ROW_HEIGHT, offset });
        offset += ROW_HEIGHT;
      });
      flat.push({ length: 0, offset });
    });
    return (_data: unknown, index: number) => ({ ...flat[index], index });
  }, [sections]);

  let body: React.ReactNode;
  if (loading) {
    body = (
      <View style={s.listWrap} accessible accessibilityLabel="Loading stores">
        {Array.from({ length: SKELETON_ROWS }, (_, i) => (
          <View key={i} style={s.skeletonRow}>
            <View style={s.skeletonAvatar} />
            <View style={s.skeletonName} />
            <View style={s.skeletonButton} />
          </View>
        ))}
      </View>
    );
  } else if (error) {
    body = (
      <EmptyState
        icon="cloud-offline-outline"
        title="Could not load stores"
        hint="Check your connection and try again."
        actionLabel="Retry"
        onAction={refetch}
      />
    );
  } else if (sections.length === 0 && trimmed) {
    body = (
      <EmptyState
        icon="search-outline"
        title={`No stores match "${query.trim()}"`}
        hint="Check the spelling or try a different word."
        actionLabel="Clear search"
        onAction={() => setQuery('')}
      />
    );
  } else if (sections.length === 0 && filter === 'following') {
    body = (
      <EmptyState
        icon="storefront-outline"
        title="You are not following any stores"
        hint="Switch to All and tap Follow on a store."
        actionLabel="Show all stores"
        onAction={() => setFilter('all')}
      />
    );
  } else if (sections.length === 0) {
    body = <EmptyState icon="storefront-outline" title="No stores yet" hint="Check back soon." />;
  } else {
    body = (
      <View style={s.listWrap}>
        <SectionList
          ref={listRef}
          sections={sections}
          keyExtractor={(item) => item.name}
          stickySectionHeadersEnabled
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          getItemLayout={getItemLayout}
          renderSectionHeader={({ section }) => (
            <View style={s.header} accessibilityRole="header" testID={`stores-header-${section.title}`}>
              <Text style={s.headerText}>{section.title}</Text>
            </View>
          )}
          renderItem={({ item }) => (
            <StoreRow
              name={item.display}
              following={subscribedStores.includes(item.name)}
              isNew={newStoreNames.has(item.name)}
              onToggle={() => toggleStoreSubscription(item.name)}
              padRight={showIndex ? INDEX_GUTTER : undefined}
            />
          )}
        />
        {showIndex ? (
          <View
            style={s.index}
            testID="stores-index"
            onStartShouldSetResponder={() => true}
            onMoveShouldSetResponder={() => true}
            onResponderGrant={jumpTo}
            onResponderMove={jumpTo}
          >
            {sections.map((section) => (
              <Text key={section.title} style={s.indexLetter} pointerEvents="none">
                {section.title}
              </Text>
            ))}
          </View>
        ) : null}
      </View>
    );
  }

  return (
    <SafeAreaView style={s.screen} edges={['bottom']}>
      <View style={s.controls}>
        <View style={s.searchRow}>
          <SearchBar value={query} onChangeText={setQuery} placeholder="Search stores" />
        </View>
      </View>
      <View style={s.tabs}>
        <UnderlineTabs tabs={FILTER_TABS} selected={filter} onSelect={setFilter} testIDPrefix="stores-tab" />
      </View>
      {body}
    </SafeAreaView>
  );
}

function makeStyles(colors: ReturnType<typeof useTheme>['colors']) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    searchRow: { flexDirection: 'row' },
    controls: { paddingHorizontal: 16, paddingTop: 12 },
    tabs: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
    skeletonRow: { height: ROW_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 },
    skeletonAvatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.border },
    skeletonName: { flex: 1, maxWidth: 140, height: 10, borderRadius: 4, backgroundColor: colors.border },
    skeletonButton: { marginLeft: 'auto', width: 96, height: 32, borderRadius: 18, backgroundColor: colors.border },
    listWrap: { flex: 1 },
    header: {
      height: HEADER_HEIGHT,
      justifyContent: 'center',
      paddingHorizontal: 16,
      backgroundColor: colors.background,
    },
    headerText: { color: colors.textSecondary, fontSize: 13, fontWeight: '600' },
    index: {
      position: 'absolute',
      right: 0,
      top: 0,
      bottom: 0,
      width: 24,
      alignItems: 'center',
      justifyContent: 'flex-start',
    },
    indexLetter: {
      height: INDEX_LETTER_HEIGHT,
      fontSize: 11,
      fontWeight: '700',
      color: colors.tabActive,
    },
  });
}
