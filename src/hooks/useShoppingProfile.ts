import { useCallback, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { useSubscribedStores } from '../context/UserContext';
import { supabase } from '../lib/supabase';
import { profileFit } from '../utils/profileFit';
import { EMPTY_FILTERS, type SearchFilters } from '../utils/searchFilters';
import { genderForSections, knownSections, type Section, type SizePreferences } from '../utils/sizeProfile';

export type ShoppingProfileValues = {
  genderPreference: string | null;
  shoppingFor: Section[];
  sizePreferences: SizePreferences | null;
  categoryPreferences: string[];
  priceMin: number | null;
  priceMax: number | null;
};

/** Pure: builds search filters from profile values and the followed stores. */
export function buildSearchFilters(values: ShoppingProfileValues, stores: string[]): SearchFilters {
  return {
    ...EMPTY_FILTERS,
    stores: [...stores],
    // Null gender means "show everything", so no gender filter. A profile with no section keeps its gender.
    gender: values.shoppingFor.length > 0 ? genderForSections(values.shoppingFor) : values.genderPreference,
    // SearchFilters holds one category. With several picked, leave it empty so no pick is dropped.
    category: values.categoryPreferences.length === 1 ? values.categoryPreferences[0] : null,
    priceMin: values.priceMin,
    priceMax: values.priceMax,
    fit: profileFit(values.shoppingFor, values.sizePreferences),
  };
}

export function useShoppingProfile() {
  const { user, profile, refreshProfile } = useAuth();
  const subscribedStores = useSubscribedStores();

  const values: ShoppingProfileValues = useMemo(
    () => ({
      genderPreference: profile?.gender_preference ?? null,
      shoppingFor: knownSections(profile?.shopping_for),
      sizePreferences: profile?.size_preferences ?? null,
      categoryPreferences: profile?.category_preferences ?? [],
      priceMin: profile?.price_min ?? null,
      priceMax: profile?.price_max ?? null,
    }),
    [profile]
  );

  const isOnboarded = !!profile?.onboarded_at;

  /** Saves the values and marks the user onboarded. Resolves with an error instead of throwing. */
  const saveShoppingProfile = useCallback(
    async (next: ShoppingProfileValues): Promise<{ error: Error | null }> => {
      if (!user?.id) return { error: new Error('Not signed in.') };
      try {
        const { data, error } = await supabase
          .from('profiles')
          .update({
            onboarded_at: new Date().toISOString(),
            gender_preference: next.genderPreference,
            shopping_for: next.shoppingFor,
            size_preferences: next.sizePreferences,
            category_preferences: next.categoryPreferences,
            price_min: next.priceMin,
            price_max: next.priceMax,
          })
          .eq('id', user.id)
          .select('id');
        if (error) return { error: new Error(error.message) };
        // An update that matches no row (no profile row) returns no error, so check for a row.
        if (!data || data.length === 0) return { error: new Error('Profile not found.') };
        await refreshProfile();
        return { error: null };
      } catch (e) {
        return { error: e instanceof Error ? e : new Error('Could not save your profile.') };
      }
    },
    [user?.id, refreshProfile]
  );

  const toSearchFilters = useCallback(
    () => buildSearchFilters(values, subscribedStores),
    [values, subscribedStores]
  );

  return { ...values, isOnboarded, saveShoppingProfile, toSearchFilters };
}
