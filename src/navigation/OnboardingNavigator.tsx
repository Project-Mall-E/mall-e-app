// First-run setup: who the user shops for, sizes (when a section is picked), shops, optional categories and price, then a closing screen.
// Skip on any step finishes the setup with the picks so far, so the flow does not come back.
import React, { useCallback, useEffect, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Text } from '../components/AppText';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';
import { ErrorBox, PrimaryButton } from '../components/Form';
import KeyboardView from '../components/KeyboardView';
import { useSubscribedStores, useUserActions, useUserSelector } from '../context/UserContext';
import { useOnboardingFacets } from '../hooks/useOnboardingFacets';
import { useShoppingProfile } from '../hooks/useShoppingProfile';
import { useStores } from '../hooks/useStores';
import { profileFailureText } from '../lib/profileStore';
import { sizePromptKey } from '../lib/sizePromptKey';
import { PRICE_BANDS } from '../utils/searchFilters';
import { cleanSizes, genderColumnFor, knownSections, type Section, type SizePreferences } from '../utils/sizeProfile';
import { DoneStep, PreferencesStep, SectionsStep, SizesStep, StoresStep } from '../screens/onboarding/OnboardingSteps';
import { reportError } from '../lib/errorReporting';

export default function OnboardingNavigator() {
  const { colors } = useTheme();
  const s = makeStyles(colors);
  const subscribedStores = useSubscribedStores();
  const accountId = useUserSelector((values) => values.accountId);
  const { toggleStoreSubscription } = useUserActions();
  const { saveShoppingProfile } = useShoppingProfile();
  const { stores, loading, error, refetch } = useStores();
  const {
    categories,
    loading: categoriesLoading,
    failed: categoriesFailed,
    retry: retryCategories,
  } = useOnboardingFacets();

  const [step, setStep] = useState(0);
  // No section means "Show me everything".
  const [sections, setSections] = useState<Section[]>([]);
  const [sizes, setSizes] = useState<SizePreferences>({});
  // Starts empty on purpose: the picks replace the default store.
  const [picked, setPicked] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [pickedCategories, setPickedCategories] = useState<string[]>([]);
  const [priceIndex, setPriceIndex] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // The size step only exists with a section. The sections can only change on the first step, so the index stays true.
  const steps = ['sections', ...(sections.length > 0 ? ['sizes'] : []), 'stores', 'preferences', 'done'];
  const current = steps[step];
  const isLast = step === steps.length - 1;
  const next = () => setStep((n) => n + 1);

  const toggleSection = (section: Section) => {
    const removed = sections.includes(section);
    setSections(knownSections(removed ? sections.filter((s) => s !== section) : [...sections, section]));
    if (removed) setSizes(({ [section]: _dropped, ...rest }) => rest);
  };
  const showEverything = () => {
    setSections([]);
    setSizes({});
  };
  const skipSizes = () => {
    setSizes({});
    next();
  };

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
    // This setup asks for sizes, so Home must not ask again. Written before the save, which opens Home.
    if (accountId) {
      await AsyncStorage.setItem(sizePromptKey(accountId), '1').catch((error) => {
        reportError('Error saving the size message flag', error);
      });
    }
    const band = priceIndex === null ? null : PRICE_BANDS[priceIndex];
    const failure = await saveShoppingProfile({
      genderPreference: genderColumnFor(sections),
      shoppingFor: sections,
      sizePreferences: cleanSizes(sizes, sections),
      categoryPreferences: pickedCategories,
      priceMin: band?.min ?? null,
      priceMax: band?.max ?? null,
    });
    // On success the profile reload swaps this navigator for the main tabs.
    if (failure) setSaveError(profileFailureText(failure));
    setSaving(false);
  }, [saving, accountId, picked, subscribedStores, toggleStoreSubscription, priceIndex, saveShoppingProfile, sections, sizes, pickedCategories]);

  const togglePick = (name: string) =>
    setPicked((prev) => (prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name]));
  const toggleCategory = (value: string) =>
    setPickedCategories((prev) => (prev.includes(value) ? prev.filter((v) => v !== value) : [...prev, value]));

  const canContinue = current !== 'stores' || picked.length > 0;

  return (
    <KeyboardView style={s.screen}>
      <SafeAreaView style={s.fill} edges={['top', 'bottom']}>
        <View style={s.top}>
          <View style={s.side}>
            {step > 0 ? (
              <Pressable onPress={back} disabled={saving} style={s.topButton} accessibilityRole="button" accessibilityLabel="Back" hitSlop={8}>
                <Text style={s.link}>Back</Text>
              </Pressable>
            ) : null}
          </View>
          <Text style={s.progress}>{`Step ${step + 1} of ${steps.length}`}</Text>
          <View style={[s.side, s.sideEnd]}>
            {/* On the size step, Skip leaves out only the sizes. Elsewhere it ends the setup. */}
            <Pressable
              onPress={current === 'sizes' ? skipSizes : finish}
              disabled={saving}
              style={s.topButton}
              accessibilityRole="button"
              accessibilityLabel={current === 'sizes' ? 'Skip sizes' : 'Skip'}
              hitSlop={8}
            >
              <Text style={s.link}>{current === 'sizes' ? 'Skip sizes' : 'Skip'}</Text>
            </Pressable>
          </View>
        </View>

        <View style={s.content} pointerEvents={saving ? 'none' : 'auto'}>
          {current === 'sections' ? (
            <SectionsStep value={sections} onToggle={toggleSection} onEverything={showEverything} />
          ) : null}
          {current === 'sizes' ? <SizesStep sections={sections} sizes={sizes} onChange={setSizes} /> : null}
          {current === 'stores' ? (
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
          {current === 'preferences' ? (
            <PreferencesStep
              categories={categories}
              categoriesLoading={categoriesLoading}
              categoriesFailed={categoriesFailed}
              onRetryCategories={retryCategories}
              pickedCategories={pickedCategories}
              onToggleCategory={toggleCategory}
              priceIndex={priceIndex}
              onPrice={setPriceIndex}
            />
          ) : null}
          {current === 'done' ? <DoneStep /> : null}
        </View>

        <View style={s.footer}>
          {saveError ? <ErrorBox message={saveError} onRetry={finish} retryDisabled={saving} /> : null}
          <PrimaryButton
            label={isLast ? 'Finish' : 'Continue'}
            onPress={isLast ? finish : next}
            disabled={!canContinue}
            loading={saving}
            loadingLabel="Saving"
          />
        </View>
      </SafeAreaView>
    </KeyboardView>
  );
}

function makeStyles(colors: ReturnType<typeof useTheme>['colors']) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    fill: { flex: 1 },
    top: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 8 },
    // Equal sides keep the step count centered, with or without Back.
    side: { minWidth: 72, alignItems: 'flex-start' },
    sideEnd: { alignItems: 'flex-end' },
    topButton: { minHeight: 48, justifyContent: 'center' },
    progress: { flex: 1, textAlign: 'center', color: colors.textSecondary, fontSize: 13 },
    link: { color: colors.primary, fontSize: 16, fontWeight: '600' },
    content: { flex: 1 },
    footer: { paddingHorizontal: 20, paddingVertical: 12, gap: 8 },
  });
}
