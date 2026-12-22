import React, { useEffect, useRef, useState } from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { Text } from './AppText';
import { Dialog, DialogOption } from './Dialog';
import { ErrorBox, PrimaryButton, SecondaryButton } from './Form';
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
          <DialogOption key={g.value} label={genderLabel(g.value)} selected={gender === g.value} onPress={() => setGender(g.value)} />
        ))}
        <DialogOption label="Show me everything" selected={gender === null} onPress={() => setGender(null)} />
      </>
    );
  } else if (field === 'categories') {
    body = loading ? (
      <ActivityIndicator style={styles.loading} color={colors.tabActive} accessibilityLabel="Loading categories" />
    ) : facetError ? (
      <ErrorBox message="Could not load categories." onRetry={retry} />
    ) : categoryOptions.length === 0 ? (
      <Text style={{ color: colors.textSecondary, fontSize: 16 }}>No categories are available yet.</Text>
    ) : (
        categoryOptions.map((c) => (
          <DialogOption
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
        {unmatched ? <DialogOption label={priceLabel(priceMin, priceMax)} selected={band === -2} onPress={() => setBand(-2)} /> : null}
        <DialogOption label="Any price" selected={band === -1} onPress={() => setBand(-1)} />
        {PRICE_BANDS.map((b, i) => (
          <DialogOption key={b.label} label={b.label} selected={band === i} onPress={() => setBand(i)} />
        ))}
      </>
    );
  }

  return (
    <Dialog
      visible={visible}
      title={TITLES[field]}
      onRequestClose={close}
      backdropLabel="Close editor"
      buttons={[
        <SecondaryButton key="cancel" label="Cancel" onPress={close} disabled={saving} />,
        <PrimaryButton key="save" label="Save" onPress={save} loading={saving} />,
      ]}
    >
      {/* The rows sit flush; the dialog's own spacing goes between the list and the error. */}
      <View>{body}</View>
      {error ? <ErrorBox message={error} /> : null}
    </Dialog>
  );
}

const styles = StyleSheet.create({
  loading: { padding: 20 },
});
