// The four step bodies of the onboarding flow. State and saving live in OnboardingNavigator.
import React, { useMemo } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import SearchBar from '../../components/SearchBar';
import EmptyState from '../../components/EmptyState';
import { useTheme } from '../../context/ThemeContext';
import { foldText, groupStoresByLetter } from '../../utils/groupStoresByLetter';
import { formatFacetValue, PRICE_BANDS, type FacetOption } from '../../utils/searchFilters';

type Colors = ReturnType<typeof useTheme>['colors'];

const GENDER_LABELS: Record<string, string> = { mens: "Men's", womens: "Women's" };
export const genderLabel = (value: string) => GENDER_LABELS[value] ?? formatFacetValue(value);

function useStyles() {
  const { colors } = useTheme();
  return { colors, s: makeStyles(colors) };
}

function Option({ label, selected, onPress, multi }: { label: string; selected: boolean; onPress: () => void; multi?: boolean }) {
  const { s } = useStyles();
  return (
    <Pressable
      onPress={onPress}
      style={[s.option, selected && s.optionSelected]}
      accessibilityRole={multi ? 'checkbox' : 'radio'}
      accessibilityState={multi ? { checked: selected } : { selected }}
      accessibilityLabel={label}
    >
      <Text style={[s.optionText, selected && s.optionTextSelected]}>{label}</Text>
    </Pressable>
  );
}

export function GenderStep({
  genders,
  value,
  onChange,
}: {
  genders: FacetOption[];
  value: string | null;
  onChange: (next: string | null) => void;
}) {
  const { s } = useStyles();
  return (
    <View style={s.body}>
      <Text style={s.title}>What do you shop for?</Text>
      <Text style={s.hint}>We use this to fill your Home page.</Text>
      <View style={s.options}>
        {genders.map((g) => (
          <Option key={g.value} label={genderLabel(g.value)} selected={value === g.value} onPress={() => onChange(g.value)} />
        ))}
        <Option label="Show me everything" selected={value === null} onPress={() => onChange(null)} />
      </View>
    </View>
  );
}

export function StoresStep({
  stores,
  loading,
  error,
  refetch,
  picked,
  query,
  onQuery,
  onToggle,
}: {
  stores: string[];
  loading: boolean;
  error: string | null;
  refetch: () => void;
  picked: string[];
  query: string;
  onQuery: (q: string) => void;
  onToggle: (name: string) => void;
}) {
  const { colors, s } = useStyles();
  const trimmed = foldText(query.trim());
  const sections = useMemo(
    () =>
      groupStoresByLetter(stores)
        .map((sec) => ({ ...sec, data: sec.data.filter((e) => !trimmed || foldText(e.display).includes(trimmed)) }))
        .filter((sec) => sec.data.length > 0),
    [stores, trimmed]
  );

  let list: React.ReactNode;
  if (loading) {
    list = (
      <View style={s.center} accessibilityLabel="Loading stores">
        <ActivityIndicator size="large" color={colors.tabActive} />
      </View>
    );
  } else if (error) {
    list = (
      <EmptyState
        icon="cloud-offline-outline"
        title="Could not load stores"
        hint="Check your connection and try again."
        actionLabel="Retry"
        onAction={refetch}
      />
    );
  } else if (sections.length === 0) {
    list = <EmptyState icon="search-outline" title="No stores match" hint="Try a different word." />;
  } else {
    list = (
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.storeList}>
        {sections.map((sec) => (
          <View key={sec.title}>
            <Text style={s.letter} accessibilityRole="header">
              {sec.title}
            </Text>
            {sec.data.map((e) => {
              const on = picked.includes(e.name);
              return (
                <Pressable
                  key={e.name}
                  onPress={() => onToggle(e.name)}
                  style={s.storeRow}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={e.display}
                >
                  <Text style={s.storeName} numberOfLines={1}>
                    {e.display}
                  </Text>
                  <View style={[s.check, on && s.checkOn]}>{on ? <Text style={s.checkMark}>✓</Text> : null}</View>
                </Pressable>
              );
            })}
          </View>
        ))}
      </ScrollView>
    );
  }

  return (
    <View style={[s.body, s.grow]}>
      <Text style={s.title}>Which shops do you like?</Text>
      <Text style={s.hint}>
        {picked.length === 0 ? 'Pick at least one shop.' : `${picked.length} selected`}
      </Text>
      <View style={s.search}>
        <SearchBar value={query} onChangeText={onQuery} placeholder="Search stores" />
      </View>
      <View style={s.grow}>{list}</View>
    </View>
  );
}

export function PreferencesStep({
  categories,
  pickedCategories,
  onToggleCategory,
  priceIndex,
  onPrice,
}: {
  categories: FacetOption[];
  pickedCategories: string[];
  onToggleCategory: (value: string) => void;
  priceIndex: number | null;
  onPrice: (index: number | null) => void;
}) {
  const { s } = useStyles();
  return (
    <ScrollView style={s.grow} contentContainerStyle={s.body}>
      <Text style={s.title}>Anything else?</Text>
      <Text style={s.hint}>This step is optional.</Text>
      {categories.length > 0 ? (
        <>
          <Text style={s.group}>Categories</Text>
          <View style={s.wrapRow}>
            {categories.map((c) => (
              <Option
                key={c.value}
                multi
                label={formatFacetValue(c.value)}
                selected={pickedCategories.includes(c.value)}
                onPress={() => onToggleCategory(c.value)}
              />
            ))}
          </View>
        </>
      ) : null}
      <Text style={s.group}>Price range</Text>
      <View style={s.wrapRow}>
        {PRICE_BANDS.map((b, i) => (
          <Option key={b.label} label={b.label} selected={priceIndex === i} onPress={() => onPrice(priceIndex === i ? null : i)} />
        ))}
      </View>
    </ScrollView>
  );
}

export function DoneStep() {
  const { s } = useStyles();
  return (
    <View style={s.body}>
      <Text style={s.title}>You are all set</Text>
      <Text style={s.hint}>
        You can change all of this in Settings and with the filters on Home.
      </Text>
    </View>
  );
}

function makeStyles(colors: Colors) {
  return StyleSheet.create({
    body: { paddingHorizontal: 20, paddingTop: 16, gap: 8 },
    grow: { flex: 1 },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    title: { color: colors.text, fontSize: 26, fontWeight: '700' },
    hint: { color: colors.textSecondary, fontSize: 15, lineHeight: 21 },
    group: { color: colors.text, fontSize: 16, fontWeight: '600', marginTop: 16 },
    options: { gap: 12, marginTop: 16 },
    wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 8 },
    option: {
      minHeight: 52,
      paddingHorizontal: 18,
      borderRadius: 26,
      borderWidth: 1,
      borderColor: colors.border,
      justifyContent: 'center',
      backgroundColor: colors.surface,
    },
    optionSelected: { backgroundColor: colors.tabActive, borderColor: colors.tabActive },
    optionText: { color: colors.text, fontSize: 16, fontWeight: '600' },
    optionTextSelected: { color: colors.inverseText },
    search: { marginTop: 8 },
    storeList: { paddingBottom: 16 },
    letter: { color: colors.textSecondary, fontSize: 14, fontWeight: '700', paddingTop: 12, paddingBottom: 4 },
    storeRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12 },
    storeName: { flex: 1, color: colors.text, fontSize: 16, fontWeight: '600' },
    check: {
      width: 26,
      height: 26,
      borderRadius: 13,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkOn: { backgroundColor: colors.tabActive, borderColor: colors.tabActive },
    checkMark: { color: colors.inverseText, fontSize: 14, fontWeight: '700' },
  });
}
