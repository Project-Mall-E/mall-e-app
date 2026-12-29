// The step bodies of the onboarding flow. State and saving live in OnboardingNavigator.
import React, { useMemo } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '../../components/AppText';
import SearchBar from '../../components/SearchBar';
import EmptyState from '../../components/EmptyState';
import SizeFields from '../../components/SizeFields';
import { ErrorBox } from '../../components/Form';
import { useTheme } from '../../context/ThemeContext';
import { groupStoresByLetter, storeMatchesQuery } from '../../utils/groupStoresByLetter';
import { formatFacetValue, PRICE_BANDS, type FacetOption } from '../../utils/searchFilters';
import { SECTION_LABELS, SECTIONS, type Section, type SizePreferences } from '../../utils/sizeProfile';

type Colors = ReturnType<typeof useTheme>['colors'];

const CHECK_SIZE = 18;
const CHECK_GAP = 6;
const CHIP_PADDING = 28;

function useStyles() {
  const { colors } = useTheme();
  return { colors, s: makeStyles(colors) };
}

// A selected option shows a check mark as well as the fill, so color is not the only sign.
type OptionProps = {
  label: string;
  selected: boolean;
  onPress: () => void;
  /** One of several picks: a checkbox. Otherwise one choice of a list. */
  multi?: boolean;
  /** Sized to its label, for a wrapping row. A multi pick is always one. */
  chip?: boolean;
};

function Option({ label, selected, onPress, multi, chip = multi }: OptionProps) {
  const { colors, s } = useStyles();
  return (
    <Pressable
      onPress={onPress}
      style={[s.option, chip && s.chip, selected && s.optionSelected, chip && selected && s.chipSelected]}
      accessibilityRole={multi ? 'checkbox' : 'radio'}
      accessibilityState={multi ? { checked: selected } : { selected }}
      accessibilityLabel={label}
    >
      {chip && selected ? <Ionicons name="checkmark" size={CHECK_SIZE} color={colors.primaryText} /> : null}
      <Text style={[s.optionText, !chip && s.optionTextWide, selected && s.optionTextSelected]}>{label}</Text>
      {!chip && selected ? <Ionicons name="checkmark" size={CHECK_SIZE} color={colors.primaryText} /> : null}
    </Pressable>
  );
}

export function SectionsStep({
  value,
  onToggle,
  onEverything,
}: {
  value: Section[];
  onToggle: (section: Section) => void;
  onEverything: () => void;
}) {
  const { s } = useStyles();
  return (
    <ScrollView style={s.grow} contentContainerStyle={s.body}>
      <Text style={s.title}>What do you shop for?</Text>
      <Text style={s.hint}>Pick one or more. We use this to fill your Home page.</Text>
      <View style={s.options}>
        {SECTIONS.map((section) => (
          <Option
            key={section}
            multi
            chip={false}
            label={SECTION_LABELS[section]}
            selected={value.includes(section)}
            onPress={() => onToggle(section)}
          />
        ))}
        <Option label="Show me everything" selected={value.length === 0} onPress={onEverything} />
      </View>
    </ScrollView>
  );
}

export function SizesStep({
  sections,
  sizes,
  onChange,
}: {
  sections: Section[];
  sizes: SizePreferences;
  onChange: (next: SizePreferences) => void;
}) {
  const { s } = useStyles();
  return (
    <ScrollView style={s.grow} contentContainerStyle={s.body}>
      <Text style={s.title}>What are your sizes?</Text>
      <Text style={s.hint}>We point out your sizes on each product. This step is optional.</Text>
      <View style={s.sizes}>
        <SizeFields sections={sections} sizes={sizes} onChange={onChange} />
      </View>
    </ScrollView>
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
  const trimmed = query.trim();
  const sections = useMemo(
    () =>
      groupStoresByLetter(stores)
        .map((sec) => ({ ...sec, data: sec.data.filter((e) => storeMatchesQuery(e.name, trimmed)) }))
        .filter((sec) => sec.data.length > 0),
    [stores, trimmed]
  );

  let list: React.ReactNode;
  if (loading) {
    list = (
      <View style={s.center} accessibilityLabel="Loading stores">
        <ActivityIndicator size="large" color={colors.primary} />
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
  categoriesLoading,
  categoriesFailed,
  onRetryCategories,
  pickedCategories,
  onToggleCategory,
  priceIndex,
  onPrice,
}: {
  categories: FacetOption[];
  categoriesLoading: boolean;
  categoriesFailed: boolean;
  onRetryCategories: () => void;
  pickedCategories: string[];
  onToggleCategory: (value: string) => void;
  priceIndex: number | null;
  onPrice: (index: number | null) => void;
}) {
  const { colors, s } = useStyles();
  return (
    <ScrollView style={s.grow} contentContainerStyle={s.body}>
      <Text style={s.title}>Anything else?</Text>
      <Text style={s.hint}>This step is optional.</Text>
      {categoriesLoading || categoriesFailed || categories.length > 0 ? (
        <Text style={s.group}>Categories</Text>
      ) : null}
      {categoriesLoading ? (
        <ActivityIndicator style={s.loading} color={colors.primary} accessibilityLabel="Loading categories" />
      ) : categoriesFailed ? (
        <ErrorBox message="Could not load categories." onRetry={onRetryCategories} />
      ) : categories.length > 0 ? (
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
      ) : null}
      <Text style={s.group}>Price range</Text>
      <View style={s.wrapRow}>
        {PRICE_BANDS.map((b, i) => (
          <Option key={b.label} chip label={b.label} selected={priceIndex === i} onPress={() => onPrice(priceIndex === i ? null : i)} />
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
    body: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 8, gap: 8 },
    grow: { flex: 1 },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
    title: { color: colors.text, fontSize: 26, fontWeight: '700' },
    hint: { color: colors.textSecondary, fontSize: 15, lineHeight: 21 },
    group: { color: colors.text, fontSize: 16, fontWeight: '600', marginTop: 16 },
    options: { gap: 12, marginTop: 16 },
    sizes: { marginTop: 8 },
    loading: { alignSelf: 'flex-start', marginTop: 8 },
    wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 8 },
    option: {
      minHeight: 52,
      paddingHorizontal: 18,
      paddingVertical: 8,
      borderRadius: 26,
      borderWidth: 1,
      borderColor: colors.border,
      flexDirection: 'row',
      alignItems: 'center',
      gap: CHECK_GAP,
      backgroundColor: colors.surface,
    },
    optionSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
    chip: { paddingHorizontal: CHIP_PADDING },
    // The check mark takes its room from the padding, so a pick does not move the other chips.
    chipSelected: { paddingHorizontal: CHIP_PADDING - (CHECK_SIZE + CHECK_GAP) / 2 },
    optionText: { color: colors.text, fontSize: 16, fontWeight: '600' },
    optionTextWide: { flex: 1 },
    optionTextSelected: { color: colors.primaryText },
    // A row, so that the search bar keeps its height.
    search: { flexDirection: 'row', marginTop: 8 },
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
    checkOn: { backgroundColor: colors.primary, borderColor: colors.primary },
    checkMark: { color: colors.primaryText, fontSize: 14, fontWeight: '700' },
  });
}
