import { useCallback, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { useSubscribedStores } from '../context/UserContext';
import { profileStore, type ProfileChanges, type ProfileFailure } from '../lib/profileStore';
import type { Profile } from '../types';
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

/** A text that is equal for equal values. The order of keys and of picks does not matter. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).sort().join()}]`;
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  return `{${Object.entries(value)
    .map(([key, v]) => `${key}:${canonical(v)}`)
    .sort()
    .join()}}`;
}

/** Whether two profile values are the same to the user. */
export const sameValue = (a: unknown, b: unknown) => canonical(a) === canonical(b);

/** Pure: the columns for the values that differ. A price range is one value, so both ends go together. */
export function changedColumns(before: ShoppingProfileValues, next: ShoppingProfileValues): ProfileChanges {
  const columns: ProfileChanges = {};
  if (!sameValue(before.genderPreference, next.genderPreference)) columns.gender_preference = next.genderPreference;
  if (!sameValue(before.shoppingFor, next.shoppingFor)) columns.shopping_for = next.shoppingFor;
  if (!sameValue(before.sizePreferences, next.sizePreferences)) columns.size_preferences = next.sizePreferences;
  if (!sameValue(before.categoryPreferences, next.categoryPreferences)) columns.category_preferences = next.categoryPreferences;
  if (before.priceMin !== next.priceMin || before.priceMax !== next.priceMax) {
    columns.price_min = next.priceMin;
    columns.price_max = next.priceMax;
  }
  return columns;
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

  /**
   * Saves what differs between `before`, the values the user started from, and `next`, and marks the
   * user onboarded. Columns the user did not change are not sent, so old values on this phone cannot
   * undo a newer change. Resolves to why it failed, or null.
   */
  const saveShoppingProfile = useCallback(
    async (next: ShoppingProfileValues, before: ShoppingProfileValues = values): Promise<ProfileFailure | null> => {
      if (!user?.id) return { kind: 'noProfile' };
      const changes = changedColumns(before, next);
      if (!isOnboarded) changes.onboarded_at = new Date().toISOString();
      if (Object.keys(changes).length === 0) return null;
      const failure = await profileStore.save(user.id, changes);
      if (failure) return failure;
      // The values come from this file's own types, which are narrower than the stored JSON.
      await refreshProfile(changes as Partial<Profile>);
      return null;
    },
    [user?.id, values, isOnboarded, refreshProfile]
  );

  const toSearchFilters = useCallback(
    () => buildSearchFilters(values, subscribedStores),
    [values, subscribedStores]
  );

  return { ...values, isOnboarded, saveShoppingProfile, toSearchFilters };
}
