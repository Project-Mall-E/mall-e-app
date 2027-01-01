import React, { memo, useState } from 'react';
import { View, Pressable, ScrollView, StyleSheet, ActivityIndicator } from 'react-native';
import { Text } from './AppText';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { formatStoreName } from '../utils/storeName';
import { filterChips } from '../utils/filterChips';
import SizeNotice from './SizeNotice';
import ProfileChip, { showsProfileChip } from './ProfileChip';
import { KIDS_SECTIONS, fittingRanges, rangeLabel, sizeOptionLabel, sizeOptionsFor } from '../utils/sizeFilters';
import {
  SearchFilters,
  SearchFacets,
  EMPTY_FILTERS,
  PRICE_BANDS,
  FacetOption,
  hasActiveFilters,
  withSelected,
  formatFacetValue,
} from '../utils/searchFilters';

export type FilterGroup = 'store' | 'gender' | 'category' | 'size' | 'colour' | 'price';

const GROUPS: { key: FilterGroup; label: string }[] = [
  { key: 'store', label: 'Store' },
  { key: 'gender', label: 'Gender' },
  { key: 'category', label: 'Category' },
  { key: 'size', label: 'Size' },
  { key: 'colour', label: 'Color' },
  { key: 'price', label: 'Price' },
];

type Props = {
  filters: SearchFilters;
  facets: SearchFacets;
  /** The counts in `facets` are not yet the ones for these filters. */
  facetsLoading?: boolean;
  /** The counts could not be loaded. */
  facetsError?: boolean;
  onRetryFacets?: () => void;
  onChange: (next: SearchFilters) => void;
  /** True when the filters differ from the profile defaults. Shows "Reset to my profile" when `onReset` is also given. */
  modified?: boolean;
  onReset?: () => void;
  /** Leaves out the row of active-filter chips, for a screen that already shows them. */
  hideChips?: boolean;
  /** The group whose options show. Pass it with `onOpenGroupChange` when the screen must close it itself. */
  openGroup?: FilterGroup | null;
  onOpenGroupChange?: (group: FilterGroup | null) => void;
};

/** A filter option as a screen reader says it: "Waist 33, 1 product". */
function countedLabel(name: string, count: number): string {
  return `${name}, ${count} ${count === 1 ? 'product' : 'products'}`;
}

function toggle(list: string[], value: string): string[] {
  return list.includes(value) ? list.filter(v => v !== value) : [...list, value];
}

const SearchFilterBar = memo(function SearchFilterBar({ filters, facets, onChange, modified = false, onReset, hideChips = false, openGroup, onOpenGroupChange, facetsLoading = false, facetsError = false, onRetryFacets }: Props) {
  const { colors } = useTheme();
  const chips = filterChips(filters);
  const [ownOpen, setOwnOpen] = useState<FilterGroup | null>(null);
  const open = openGroup === undefined ? ownOpen : openGroup;
  const setOpen = onOpenGroupChange ?? setOwnOpen;

  const { store, gender, category, colour, size, size_range: sizeRange, onSale } = facets;
  // With no counts at all yet, a zero would read as "no products".
  const noCounts = facetsError || (facetsLoading && onSale === 0 && [store, gender, category, colour, size, sizeRange].every(l => l.length === 0));

  const selectedCount = (g: FilterGroup): number => {
    switch (g) {
      case 'store':
        return filters.stores.length;
      case 'gender':
        return (filters.gender ? 1 : 0) + filters.kidsSections.length;
      case 'size':
        return filters.sizes.length + filters.sizeRanges.length;
      case 'category':
        return filters.category ? 1 : 0;
      case 'colour':
        return filters.colours.length;
      case 'price':
        return filters.priceMin !== null || filters.priceMax !== null ? 1 : 0;
    }
  };

  const pill = (
    key: string,
    label: string,
    selected: boolean,
    onPress: () => void,
    opts: { disabled?: boolean; a11yLabel?: string } = {}
  ) => (
    <Pressable
      key={key}
      onPress={onPress}
      disabled={opts.disabled}
      accessibilityRole="button"
      accessibilityState={{ selected, disabled: opts.disabled }}
      accessibilityLabel={opts.a11yLabel ?? label}
      style={[
        styles.pill,
        { backgroundColor: selected ? colors.primary : colors.surface },
        opts.disabled && styles.pillDisabled,
      ]}
    >
      <Text style={[styles.pillText, { color: selected ? colors.primaryText : colors.text }]}>{label}</Text>
    </Pressable>
  );

  const optionPills = (
    options: FacetOption[],
    selected: string[],
    format: (v: string) => string,
    onPick: (v: string) => void
  ) =>
    withSelected(options, selected).map(o =>
      pill(
        o.value,
        noCounts ? format(o.value) : `${format(o.value)} (${o.count})`,
        selected.includes(o.value),
        () => onPick(o.value),
        {
          disabled: o.count === 0 && !selected.includes(o.value),
          a11yLabel: noCounts ? format(o.value) : countedLabel(format(o.value), o.count),
        }
      )
    );

  const renderOptions = () => {
    switch (open) {
      case 'store':
        return optionPills(facets.store, filters.stores, formatStoreName, v =>
          onChange({ ...filters, stores: toggle(filters.stores, v) })
        );
      case 'gender':
        return optionPills(facets.gender, filters.gender ? [filters.gender] : [], formatFacetValue, v =>
          onChange({ ...filters, gender: filters.gender === v ? null : v })
        );
      case 'category':
        return optionPills(facets.category, filters.category ? [filters.category] : [], formatFacetValue, v =>
          onChange({ ...filters, category: filters.category === v ? null : v })
        );
      case 'size': {
        const sizes = sizeOptionsFor(filters, facets.size);
        const listed = sizes.map(o => o.value);
        // The counts can still be the ones of the last gender while the new ones load.
        const fit = fittingRanges(filters.gender, filters.kidsSections);
        const counted = fit ? facets.size_range.filter(o => fit.includes(o.value)) : facets.size_range;
        const ranges = withSelected(counted, filters.sizeRanges).map(o => ({ ...o, value: `range:${o.value}` }));
        return [...ranges, ...sizes].map(o => {
          const isRange = o.value.startsWith('range:');
          const value = isRange ? o.value.slice('range:'.length) : o.value;
          const list = isRange ? filters.sizeRanges : filters.sizes;
          const name = isRange ? rangeLabel(value) : sizeOptionLabel(value, listed);
          const selected = list.includes(value);
          return pill(
            o.value,
            noCounts ? name : `${name} (${o.count})`,
            selected,
            () => onChange({ ...filters, [isRange ? 'sizeRanges' : 'sizes']: toggle(list, value) }),
            { disabled: o.count === 0 && !selected, a11yLabel: noCounts ? name : countedLabel(name, o.count) }
          );
        });
      }
      case 'colour':
        return optionPills(facets.colour, filters.colours, formatFacetValue, v =>
          onChange({ ...filters, colours: toggle(filters.colours, v) })
        );
      case 'price':
        return PRICE_BANDS.map(b => {
          const selected = filters.priceMin === b.min && filters.priceMax === b.max;
          return pill(b.label, b.label, selected, () =>
            onChange(
              selected
                ? { ...filters, priceMin: null, priceMax: null }
                : { ...filters, priceMin: b.min, priceMax: b.max }
            )
          );
        });
      default:
        return null;
    }
  };

  const options = renderOptions();
  const facetGroup = open !== null && open !== 'price' ? open : null;
  const waiting =
    facetsLoading &&
    facetGroup !== null &&
    facets[facetGroup].length === 0 &&
    (facetGroup !== 'size' || facets.size_range.length === 0);
  const sectionOptions =
    open === 'gender' && filters.gender === 'kids'
      ? KIDS_SECTIONS.map(value => ({ value, count: facets.kids_section.find(o => o.value === value)?.count ?? 0 }))
      : null;
  const noOptions = facetGroup !== null && (options?.length ?? 0) === 0;

  return (
    <View testID="search-filter-bar" style={[styles.root, { borderBottomColor: colors.border }]}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {GROUPS.map(g => {
          const n = selectedCount(g.key);
          const label = n > 0 ? `${g.label} · ${n}` : g.label;
          return pill(g.key, label, open === g.key || n > 0, () => setOpen(open === g.key ? null : g.key), {
            a11yLabel: `${g.label} filter`,
          });
        })}
        {pill(
          'on_sale',
          noCounts ? (facetsLoading ? 'On sale (…)' : 'On sale') : `On sale (${facets.onSale})`,
          filters.onSale,
          () => onChange({ ...filters, onSale: !filters.onSale }),
          {
            disabled: !noCounts && facets.onSale === 0 && !filters.onSale,
            a11yLabel: noCounts ? 'On sale' : countedLabel('On sale', facets.onSale),
          }
        )}
        {hasActiveFilters(filters) ? (
          <Pressable
            onPress={() => onChange(EMPTY_FILTERS)}
            accessibilityRole="button"
            accessibilityLabel="Clear all filters"
            style={styles.clear}
            hitSlop={8}
          >
            <Text style={[styles.clearText, { color: colors.primary }]}>Clear all</Text>
          </Pressable>
        ) : null}
      </ScrollView>
      {!hideChips && (chips.length > 0 || (modified && onReset) || showsProfileChip(filters)) ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.row}
          testID="search-filter-chips"
        >
          {modified && onReset ? (
            <Pressable
              onPress={onReset}
              accessibilityRole="button"
              accessibilityLabel="Reset to my profile"
              style={[styles.reset, { borderColor: colors.primary }]}
            >
              <Text style={[styles.pillText, { color: colors.primary }]}>Reset to my profile</Text>
            </Pressable>
          ) : null}
          <ProfileChip filters={filters} onChange={onChange} />
          {chips.map(c => (
            <Pressable
              key={c.key}
              onPress={() => onChange(c.without(filters))}
              accessibilityRole="button"
              accessibilityLabel={`${c.label}, tap to remove`}
              style={[styles.pill, styles.chip, { backgroundColor: colors.primary }]}
            >
              <Text style={[styles.pillText, { color: colors.primaryText }]}>{c.label}</Text>
              <Ionicons name="close" size={16} color={colors.primaryText} />
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      {facetsError ? (
        <View style={styles.countsError}>
          <Text style={[styles.none, { color: colors.textSecondary }]}>Could not load the filter options.</Text>
          {onRetryFacets ? (
            <Pressable onPress={onRetryFacets} accessibilityRole="button" accessibilityLabel="Retry filter options" hitSlop={8}>
              <Text style={[styles.clearText, { color: colors.primary }]}>Retry</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      {waiting ? (
        <View style={styles.countsLoading} accessible accessibilityLabel="Loading filter options">
          <ActivityIndicator size="small" color={colors.tabActive} />
          <Text style={[styles.pillText, { color: colors.textSecondary }]}>Loading options…</Text>
        </View>
      ) : noOptions && !facetsError ? (
        <Text style={[styles.none, { color: colors.textSecondary }]}>No options for this search.</Text>
      ) : open !== null && !noOptions ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
          {options}
        </ScrollView>
      ) : null}
      {sectionOptions && !waiting ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.row}
          testID="search-filter-kids"
        >
          {optionPills(sectionOptions, filters.kidsSections, formatFacetValue, v =>
            onChange({ ...filters, kidsSections: toggle(filters.kidsSections, v) })
          )}
        </ScrollView>
      ) : null}
      {hideChips ? null : <SizeNotice filters={filters} onChange={onChange} />}
    </View>
  );
});

const styles = StyleSheet.create({
  root: { paddingBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth, gap: 8 },
  row: { paddingHorizontal: 16, gap: 8, alignItems: 'center' },
  pill: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  reset: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20, borderWidth: 1.5 },
  pillDisabled: { opacity: 0.4 },
  pillText: { fontSize: 14, fontWeight: '600' },
  clear: { paddingHorizontal: 8, paddingVertical: 8 },
  clearText: { fontSize: 14, fontWeight: '600' },
  none: { paddingHorizontal: 16, fontSize: 14 },
  countsError: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
  countsLoading: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 8 },
});

export default SearchFilterBar;
