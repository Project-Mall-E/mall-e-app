// A to Z list of every supported store, with search, a Following filter and a follow button.
import React, { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  GestureResponderEvent,
  Pressable,
  SectionList,
  StyleSheet,
  View,
} from 'react-native';
import { Text } from '../components/AppText';
import { SafeAreaView } from 'react-native-safe-area-context';
import EmptyState from '../components/EmptyState';
import SearchBar from '../components/SearchBar';
import { useTheme } from '../context/ThemeContext';
import { useUser } from '../context/UserContext';
import { useStores } from '../hooks/useStores';
import { groupStoresByLetter, storeMatchesQuery, StoreEntry } from '../utils/groupStoresByLetter';

export const ROW_HEIGHT = 64;
export const HEADER_HEIGHT = 32;
/** The index shows only for a long list. */
export const INDEX_MIN_STORES = 20;
const INDEX_LETTER_HEIGHT = 18;

type Filter = 'all' | 'following';

export default function StoresScreen() {
  const { colors } = useTheme();
  const s = makeStyles(colors);
  const { subscribedStores, toggleStoreSubscription } = useUser();
  const { stores, loading, error, refetch } = useStores();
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
      <View style={s.center} accessibilityLabel="Loading stores">
        <ActivityIndicator size="large" color={colors.tabActive} />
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
          renderItem={({ item }) => {
            const following = subscribedStores.includes(item.name);
            return (
              <View style={s.row}>
                <View style={s.avatar}>
                  <Text style={s.avatarText}>{item.display.charAt(0).toUpperCase()}</Text>
                </View>
                <Text style={s.name} numberOfLines={1}>
                  {item.display}
                </Text>
                <Pressable
                  style={[s.followingButton, !following && s.followButton]}
                  onPress={() => toggleStoreSubscription(item.name)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  accessibilityRole="button"
                  accessibilityLabel={
                    following ? `Following ${item.display}. Tap to unfollow.` : `Follow ${item.display}`
                  }
                >
                  <Text style={[s.followingText, !following && s.followText]}>
                    {following ? 'Following' : 'Follow'}
                  </Text>
                </Pressable>
              </View>
            );
          }}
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
        <View style={s.toggle} accessibilityRole="tablist">
          {(['all', 'following'] as const).map((value) => (
            <Pressable
              key={value}
              style={[s.toggleItem, filter === value && s.toggleActive]}
              onPress={() => setFilter(value)}
              accessibilityRole="tab"
              accessibilityState={{ selected: filter === value }}
            >
              <Text style={[s.toggleText, filter === value && s.toggleTextActive]}>
                {value === 'all' ? 'All' : 'Following'}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
      {body}
    </SafeAreaView>
  );
}

function makeStyles(colors: ReturnType<typeof useTheme>['colors']) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    searchRow: { flexDirection: 'row' },
    controls: { paddingHorizontal: 16, paddingTop: 12, gap: 12 },
    toggle: {
      flexDirection: 'row',
      borderRadius: 18,
      borderWidth: 1,
      borderColor: colors.border,
      overflow: 'hidden',
    },
    toggleItem: { flex: 1, minHeight: 36, alignItems: 'center', justifyContent: 'center' },
    toggleActive: { backgroundColor: colors.tabActive },
    toggleText: { color: colors.text, fontSize: 14, fontWeight: '600' },
    toggleTextActive: { color: colors.primaryText },
    listWrap: { flex: 1, marginTop: 8 },
    header: {
      height: HEADER_HEIGHT,
      justifyContent: 'center',
      paddingHorizontal: 16,
      backgroundColor: colors.background,
    },
    headerText: { color: colors.textSecondary, fontSize: 14, fontWeight: '700' },
    row: {
      height: ROW_HEIGHT,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingLeft: 16,
      paddingRight: 32,
    },
    avatar: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.tabActive,
    },
    avatarText: { color: colors.primaryText, fontSize: 18, fontWeight: '700' },
    name: { flex: 1, color: colors.text, fontSize: 16, fontWeight: '600' },
    followingButton: {
      paddingVertical: 8,
      paddingHorizontal: 14,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
    },
    followingText: { color: colors.text, fontSize: 14, fontWeight: '600' },
    followButton: { backgroundColor: colors.tabActive, borderColor: colors.tabActive },
    followText: { color: colors.primaryText },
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
