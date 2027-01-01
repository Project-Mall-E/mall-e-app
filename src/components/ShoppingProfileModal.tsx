import React, { useEffect, useRef, useState } from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { Text } from './AppText';
import { Dialog, DialogOption } from './Dialog';
import { ErrorBox, PrimaryButton, SecondaryButton } from './Form';
import { useTheme } from '../context/ThemeContext';
import { sameValue, useShoppingProfile, type ShoppingProfileValues } from '../hooks/useShoppingProfile';
import { profileFailureText } from '../lib/profileStore';
import { useCatalogFacets } from '../hooks/useCatalogFacets';
import { formatFacetValue, PRICE_BANDS } from '../utils/searchFilters';
import { priceBandIndex, priceLabel } from '../utils/profileOptions';
import SizeFields from './SizeFields';
import {
  cleanSizes,
  genderColumnFor,
  knownSections,
  SECTION_LABELS,
  SECTIONS,
  type Section,
  type SizePreferences,
} from '../utils/sizeProfile';

export type ShoppingProfileField = 'shoppingFor' | 'sizes' | 'categories' | 'price';

const TITLES: Record<ShoppingProfileField, string> = {
  shoppingFor: 'Shopping for',
  sizes: 'Your sizes',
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
  const { categories, loading, failed: facetsFailed, retry } = useCatalogFacets(visible && field === 'categories');
  const [sections, setSections] = useState<Section[]>([]);
  const [sizes, setSizes] = useState<SizePreferences>({});
  const [everything, setEverything] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  // -1 = any price, -2 = keep a saved range that matches no band.
  const [band, setBand] = useState(-1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { genderPreference, shoppingFor, sizePreferences, categoryPreferences, priceMin, priceMax } = profile;
  const unmatched = (priceMin !== null || priceMax !== null) && priceBandIndex(priceMin, priceMax) < 0;
  // The values the dialog opened with: a save sends what the user changed from these.
  const opened = useRef<ShoppingProfileValues | null>(null);
  // Ignores a save that finishes after the editor was closed or reopened.
  const session = useRef(0);
  // Each time the dialog opens it starts from the saved values.
  useEffect(() => {
    if (!visible) return;
    opened.current = { genderPreference, shoppingFor, sizePreferences, categoryPreferences, priceMin, priceMax };
    setSections(shoppingFor);
    setSizes(sizePreferences ?? {});
    setEverything(false);
    setPicked(categoryPreferences);
    setBand(priceBandIndex(priceMin, priceMax) >= 0 ? priceBandIndex(priceMin, priceMax) : unmatched ? -2 : -1);
    setError(null);
    session.current += 1;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, field]);

  const save = async () => {
    const before = opened.current;
    if (!before) return;
    setSaving(true);
    setError(null);
    const next = { ...before };
    if (field === 'shoppingFor') {
      next.shoppingFor = knownSections(sections);
      const sectionsChanged = !sameValue(next.shoppingFor, before.shoppingFor);
      if (sectionsChanged) next.sizePreferences = cleanSizes(before.sizePreferences ?? {}, next.shoppingFor);
      // The same sections again keep the old column, which can hold what the sections cannot say.
      if (sectionsChanged || (everything && next.shoppingFor.length === 0)) {
        next.genderPreference = genderColumnFor(next.shoppingFor);
      }
    }
    if (field === 'sizes' && !sameValue(sizes, before.sizePreferences ?? {})) {
      next.sizePreferences = cleanSizes(sizes, before.shoppingFor);
    }
    if (field === 'categories') next.categoryPreferences = picked;
    if (field === 'price' && band !== -2) {
      next.priceMin = band >= 0 ? PRICE_BANDS[band].min : null;
      next.priceMax = band >= 0 ? PRICE_BANDS[band].max : null;
    }
    const mine = session.current;
    const failure = await profile.saveShoppingProfile(next, before);
    if (mine !== session.current) return;
    setSaving(false);
    if (failure) {
      setError(profileFailureText(failure));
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
  if (field === 'shoppingFor') {
    body = (
      <>
        {SECTIONS.map((s) => (
          <DialogOption
            key={s}
            multi
            label={SECTION_LABELS[s]}
            selected={sections.includes(s)}
            onPress={() => setSections((p) => (p.includes(s) ? p.filter((v) => v !== s) : [...p, s]))}
          />
        ))}
        <DialogOption
          label="Show me everything"
          selected={sections.length === 0}
          onPress={() => {
            setSections([]);
            setEverything(true);
          }}
        />
      </>
    );
  } else if (field === 'sizes') {
    body =
      shoppingFor.length === 0 ? (
        <Text style={{ color: colors.textSecondary, fontSize: 16 }}>
          Choose who you shop for first. Then you can add your sizes.
        </Text>
      ) : (
        <SizeFields sections={shoppingFor} sizes={sizes} onChange={setSizes} />
      );
  } else if (field === 'categories') {
    body = loading ? (
      <ActivityIndicator style={styles.loading} color={colors.tabActive} accessibilityLabel="Loading categories" />
    ) : facetsFailed ? (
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
      footer={error ? <ErrorBox message={error} /> : null}
      buttons={
        field === 'sizes' && shoppingFor.length === 0
          ? [<SecondaryButton key="cancel" label="Close" onPress={close} />]
          : [
              <SecondaryButton key="cancel" label="Cancel" onPress={close} disabled={saving} />,
              <PrimaryButton key="save" label="Save" onPress={save} loading={saving} />,
            ]
      }
    >
      {/* The rows sit flush against each other. */}
      <View>{body}</View>
    </Dialog>
  );
}

const styles = StyleSheet.create({
  loading: { padding: 20 },
});
