import React, { useEffect, useRef, useState } from 'react';
import { Modal, View, Pressable, ScrollView, ActivityIndicator, StyleSheet } from 'react-native';
import { Text } from './AppText';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useShoppingProfile } from '../hooks/useShoppingProfile';
import { useProfileFacets } from '../hooks/useProfileFacets';
import { formatFacetValue, PRICE_BANDS } from '../utils/searchFilters';
import { genderLabel, priceBandIndex, priceLabel } from '../utils/profileOptions';

export type ShoppingProfileField = 'gender' | 'categories' | 'price';

const TITLES: Record<ShoppingProfileField, string> = {
  gender: 'Gender',
  categories: 'Categories',
  price: 'Price range',
};

interface Props {
  visible: boolean;
  field: ShoppingProfileField;
  onClose: () => void;
}

/** A dialog that edits one shopping profile field and saves it with saveShoppingProfile. */
export default function ShoppingProfileModal({ visible, field, onClose }: Props) {
  const { colors } = useTheme();
  const profile = useShoppingProfile();
  const { genders, categories, loading, error: facetError, retry } = useProfileFacets(visible && field === 'categories');
  const [gender, setGender] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  // -1 = any price, -2 = keep a saved range that matches no band.
  const [band, setBand] = useState(-1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { genderPreference, categoryPreferences, priceMin, priceMax } = profile;
  const unmatched = (priceMin !== null || priceMax !== null) && priceBandIndex(priceMin, priceMax) < 0;
  // Ignores a save that finishes after the editor was closed or reopened.
  const session = useRef(0);
  // Each time the dialog opens it starts from the saved values.
  useEffect(() => {
    if (!visible) return;
    setGender(genderPreference);
    setPicked(categoryPreferences);
    setBand(priceBandIndex(priceMin, priceMax) >= 0 ? priceBandIndex(priceMin, priceMax) : unmatched ? -2 : -1);
    setError(null);
    session.current += 1;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, field]);

  const save = async () => {
    setSaving(true);
    setError(null);
    const next = {
      genderPreference,
      categoryPreferences,
      priceMin,
      priceMax,
    };
    if (field === 'gender') next.genderPreference = gender;
    if (field === 'categories') next.categoryPreferences = picked;
    if (field === 'price' && band !== -2) {
      next.priceMin = band >= 0 ? PRICE_BANDS[band].min : null;
      next.priceMax = band >= 0 ? PRICE_BANDS[band].max : null;
    }
    const mine = session.current;
    const { error: err } = await profile.saveShoppingProfile(next);
    if (mine !== session.current) return;
    setSaving(false);
    if (err) {
      setError(err.message || 'Could not save. Try again.');
      return;
    }
    onClose();
  };

  const close = () => {
    if (!saving) onClose();
  };

  const Option = ({ label, selected, multi, onPress }: { label: string; selected: boolean; multi?: boolean; onPress: () => void }) => (
    <Pressable
      style={styles.option}
      onPress={onPress}
      accessibilityRole={multi ? 'checkbox' : 'radio'}
      accessibilityLabel={label}
      accessibilityState={multi ? { checked: selected } : { selected }}
    >
      <Text style={[styles.optionText, { color: colors.text }]}>{label}</Text>
      {selected ? <Ionicons name="checkmark" size={22} color={colors.tabActive} /> : null}
    </Pressable>
  );

  // Saved picks stay listed even when the facets no longer return them, so they can be cleared.
  const categoryOptions = [
    ...categories,
    ...categoryPreferences.filter((v) => !categories.some((c) => c.value === v)).map((value) => ({ value, count: 0 })),
  ];

  let body: React.ReactNode;
  if (field === 'gender') {
    body = (
      <>
        {genders.map((g) => (
          <Option key={g.value} label={genderLabel(g.value)} selected={gender === g.value} onPress={() => setGender(g.value)} />
        ))}
        <Option label="Show me everything" selected={gender === null} onPress={() => setGender(null)} />
      </>
    );
  } else if (field === 'categories') {
    body = loading ? (
      <ActivityIndicator style={styles.loading} color={colors.tabActive} accessibilityLabel="Loading categories" />
    ) : facetError ? (
      <View style={styles.loading}>
        <Text style={{ color: colors.textSecondary, fontSize: 15 }}>Could not load categories.</Text>
        <Pressable onPress={retry} style={styles.action} accessibilityRole="button" accessibilityLabel="Retry">
          <Text style={{ color: colors.tabActive, fontSize: 16, fontWeight: '700' }}>Retry</Text>
        </Pressable>
      </View>
    ) : categoryOptions.length === 0 ? (
      <Text style={[styles.loading, { color: colors.textSecondary, fontSize: 15 }]}>No categories are available yet.</Text>
    ) : (
        categoryOptions.map((c) => (
          <Option
            key={c.value}
            multi
            label={formatFacetValue(c.value)}
            selected={picked.includes(c.value)}
            onPress={() => setPicked((p) => (p.includes(c.value) ? p.filter((v) => v !== c.value) : [...p, c.value]))}
          />
        ))
      );
  } else {
    body = (
      <>
        {unmatched ? <Option label={priceLabel(priceMin, priceMax)} selected={band === -2} onPress={() => setBand(-2)} /> : null}
        <Option label="Any price" selected={band === -1} onPress={() => setBand(-1)} />
        {PRICE_BANDS.map((b, i) => (
          <Option key={b.label} label={b.label} selected={band === i} onPress={() => setBand(i)} />
        ))}
      </>
    );
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityRole="button" accessibilityLabel="Close editor" />
        <View style={[styles.card, { backgroundColor: colors.surfaceRaised }]}>
          <Text style={[styles.title, { color: colors.text }]}>{TITLES[field]}</Text>
          <ScrollView style={styles.list}>{body}</ScrollView>
          {error ? (
            <Text style={[styles.error, { color: colors.error }]} accessibilityRole="alert">
              {error}
            </Text>
          ) : null}
          <View style={styles.actions}>
            <Pressable onPress={close} disabled={saving} style={styles.action} accessibilityRole="button" accessibilityLabel="Cancel">
              <Text style={{ color: colors.textSecondary, fontSize: 16 }}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={save}
              disabled={saving}
              style={styles.action}
              accessibilityRole="button"
              accessibilityLabel="Save"
              accessibilityState={{ disabled: saving }}
            >
              {saving ? (
                <ActivityIndicator color={colors.tabActive} />
              ) : (
                <Text style={{ color: colors.tabActive, fontSize: 16, fontWeight: '700' }}>Save</Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: 32 },
  card: { borderRadius: 16, paddingVertical: 8, maxHeight: '80%' },
  title: { fontSize: 17, fontWeight: '700', paddingHorizontal: 20, paddingVertical: 12 },
  list: { flexGrow: 0 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
    paddingHorizontal: 20,
  },
  optionText: { fontSize: 16 },
  loading: { padding: 20 },
  error: { paddingHorizontal: 20, paddingVertical: 8, fontSize: 14 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 12 },
  action: { minHeight: 44, minWidth: 72, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
});
