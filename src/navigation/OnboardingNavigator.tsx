// First-run setup: gender, shops, optional categories and price, then a closing screen.
// Skip on any step finishes the setup with the picks so far, so the flow does not come back.
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, BackHandler, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../components/AppText';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';
import { useUser } from '../context/UserContext';
import { useOnboardingFacets } from '../hooks/useOnboardingFacets';
import { useShoppingProfile } from '../hooks/useShoppingProfile';
import { useStores } from '../hooks/useStores';
import { PRICE_BANDS } from '../utils/searchFilters';
import { DoneStep, GenderStep, PreferencesStep, StoresStep } from '../screens/onboarding/OnboardingSteps';

const LAST_STEP = 3;

export default function OnboardingNavigator() {
  const { colors } = useTheme();
  const s = makeStyles(colors);
  const { subscribedStores, toggleStoreSubscription } = useUser();
  const { saveShoppingProfile } = useShoppingProfile();
  const { stores, loading, error, refetch } = useStores();
  const { genders, categories } = useOnboardingFacets();

  const [step, setStep] = useState(0);
  const [gender, setGender] = useState<string | null>(null);
  // Starts empty on purpose: the picks replace the default store.
  const [picked, setPicked] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [pickedCategories, setPickedCategories] = useState<string[]>([]);
  const [priceIndex, setPriceIndex] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const back = useCallback(() => {
    setSaveError(null);
    setStep((n) => Math.max(0, n - 1));
  }, []);

  useEffect(() => {
    if (step === 0 && !saving) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      // While saving, swallow Back so the picks cannot change under the save.
      if (!saving) back();
      return true;
    });
    return () => sub.remove();
  }, [step, back, saving]);

  const finish = useCallback(async () => {
    if (saving) return;
    setSaving(true);
    setSaveError(null);
    // Make the followed shops match the picks. With no picks (skipped), keep what the user follows now.
    if (picked.length > 0) {
      subscribedStores.filter((n) => !picked.includes(n)).forEach(toggleStoreSubscription);
      picked.filter((n) => !subscribedStores.includes(n)).forEach(toggleStoreSubscription);
    }
    const band = priceIndex === null ? null : PRICE_BANDS[priceIndex];
    const { error: saveErr } = await saveShoppingProfile({
      genderPreference: gender,
      categoryPreferences: pickedCategories,
      priceMin: band?.min ?? null,
      priceMax: band?.max ?? null,
    });
    // On success the profile reload swaps this navigator for the main tabs.
    if (saveErr) setSaveError('Could not save your choices. Check your connection and try again.');
    setSaving(false);
  }, [saving, picked, subscribedStores, toggleStoreSubscription, priceIndex, saveShoppingProfile, gender, pickedCategories]);

  const togglePick = (name: string) =>
    setPicked((prev) => (prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]));
  const toggleCategory = (value: string) =>
    setPickedCategories((prev) => (prev.includes(value) ? prev.filter((v) => v !== value) : [...prev, value]));

  const canContinue = step !== 1 || picked.length > 0;
  const isLast = step === LAST_STEP;

  return (
    <SafeAreaView style={s.screen} edges={['top', 'bottom']}>
      <View style={s.top}>
        {step > 0 ? (
          <Pressable onPress={back} disabled={saving} accessibilityRole="button" accessibilityLabel="Back" hitSlop={8}>
            <Text style={s.link}>Back</Text>
          </Pressable>
        ) : (
          <View />
        )}
        <Text style={s.progress}>{`Step ${step + 1} of ${LAST_STEP + 1}`}</Text>
        <Pressable onPress={finish} disabled={saving} accessibilityRole="button" accessibilityLabel="Skip" hitSlop={8}>
          <Text style={s.link}>Skip</Text>
        </Pressable>
      </View>

      <View style={s.content} pointerEvents={saving ? 'none' : 'auto'}>
        {step === 0 ? <GenderStep genders={genders} value={gender} onChange={setGender} /> : null}
        {step === 1 ? (
          <StoresStep
            stores={stores}
            loading={loading}
            error={error}
            refetch={refetch}
            picked={picked}
            query={query}
            onQuery={setQuery}
            onToggle={togglePick}
          />
        ) : null}
        {step === 2 ? (
          <PreferencesStep
            categories={categories}
            pickedCategories={pickedCategories}
            onToggleCategory={toggleCategory}
            priceIndex={priceIndex}
            onPrice={setPriceIndex}
          />
        ) : null}
        {step === 3 ? <DoneStep /> : null}
      </View>

      {saveError ? (
        <View style={s.errorBox} accessibilityRole="alert">
          <Text style={s.errorText}>{saveError}</Text>
          <Pressable onPress={finish} disabled={saving} accessibilityRole="button" accessibilityLabel="Retry">
            <Text style={s.retry}>Retry</Text>
          </Pressable>
        </View>
      ) : null}

      <View style={s.footer}>
        <Pressable
          onPress={isLast ? finish : () => setStep((n) => n + 1)}
          disabled={!canContinue || saving}
          style={[s.cta, (!canContinue || saving) && s.ctaDisabled]}
          accessibilityRole="button"
          accessibilityLabel={isLast ? 'Finish' : 'Continue'}
          accessibilityState={{ disabled: !canContinue || saving }}
        >
          {saving ? (
            <ActivityIndicator color={colors.primaryText} accessibilityLabel="Saving" />
          ) : (
            <Text style={s.ctaText}>{isLast ? 'Finish' : 'Continue'}</Text>
          )}
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

function makeStyles(colors: ReturnType<typeof useTheme>['colors']) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 12 },
    progress: { color: colors.textSecondary, fontSize: 13 },
    link: { color: colors.tabActive, fontSize: 16, fontWeight: '600', minWidth: 44 },
    content: { flex: 1 },
    footer: { paddingHorizontal: 20, paddingVertical: 12 },
    cta: { minHeight: 52, borderRadius: 26, backgroundColor: colors.tabActive, alignItems: 'center', justifyContent: 'center' },
    ctaDisabled: { opacity: 0.4 },
    ctaText: { color: colors.primaryText, fontSize: 17, fontWeight: '600' },
    errorBox: {
      marginHorizontal: 20,
      padding: 12,
      borderRadius: 12,
      backgroundColor: colors.errorBg,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
    },
    errorText: { flex: 1, color: colors.error, fontSize: 14 },
    retry: { color: colors.error, fontSize: 15, fontWeight: '700' },
  });
}
