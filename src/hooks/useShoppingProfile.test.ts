import { renderHook, act } from '@testing-library/react-native';
import { useShoppingProfile, buildSearchFilters } from './useShoppingProfile';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import { useSubscribedStores } from '../context/UserContext';

jest.mock('../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../context/UserContext', () => ({ useSubscribedStores: jest.fn() }));

const base = { id: 'u1', username: null, first_name: null, last_name: null, avatar_url: null, created_at: '', updated_at: '' };
const refreshProfile = jest.fn();

function setup(profile: object | null, stores: string[] = ['Nike']) {
  (useAuth as jest.Mock).mockReturnValue({ user: { id: 'u1' }, profile, refreshProfile });
  (useSubscribedStores as jest.Mock).mockReturnValue(stores);
}
function mockUpdate(result: unknown) {
  const select = jest.fn(() => (result instanceof Error ? Promise.reject(result) : Promise.resolve(result)));
  const eq = jest.fn(() => ({ select }));
  const update = jest.fn(() => ({ eq }));
  (supabase.from as jest.Mock).mockReturnValue({ update });
  return { update, eq };
}

beforeEach(() => refreshProfile.mockReset());

describe('buildSearchFilters', () => {
  const v = { genderPreference: null, shoppingFor: [], sizePreferences: null, categoryPreferences: [] as string[], priceMin: null, priceMax: null };
  it('sets no gender when the preference is null', () => {
    expect(buildSearchFilters(v, []).gender).toBeNull();
  });
  it('uses one gender', () => {
    expect(buildSearchFilters({ ...v, genderPreference: 'womens' }, []).gender).toBe('womens');
  });
  it('uses one section, none for two sections, and kids for child sections', () => {
    expect(buildSearchFilters({ ...v, shoppingFor: ['mens'] }, []).gender).toBe('mens');
    expect(buildSearchFilters({ ...v, shoppingFor: ['womens', 'girls'], genderPreference: 'womens' }, []).gender).toBeNull();
    expect(buildSearchFilters({ ...v, shoppingFor: ['girls', 'baby'] }, []).gender).toBe('kids');
  });
  it('keeps the gender of an old profile with no section', () => {
    expect(buildSearchFilters({ ...v, genderPreference: 'unisex' }, []).gender).toBe('unisex');
  });
  it('handles no stores and several stores', () => {
    expect(buildSearchFilters(v, []).stores).toEqual([]);
    expect(buildSearchFilters(v, ['Nike', 'Zara']).stores).toEqual(['Nike', 'Zara']);
  });
  it('passes the price range', () => {
    const f = buildSearchFilters({ ...v, priceMin: 12, priceMax: 90 }, []);
    expect([f.priceMin, f.priceMax]).toEqual([12, 90]);
  });
  it('keeps one category and drops the category for several', () => {
    expect(buildSearchFilters({ ...v, categoryPreferences: ['tops'] }, []).category).toBe('tops');
    expect(buildSearchFilters({ ...v, categoryPreferences: ['tops', 'shoes'] }, []).category).toBeNull();
  });
});

describe('useShoppingProfile', () => {
  it('is not onboarded when onboarded_at is null and exposes values', async () => {
    setup({ ...base, onboarded_at: null, gender_preference: 'mens', category_preferences: ['tops', 'shoes'], price_min: 5, price_max: 50 });
    const { result } = await renderHook(() => useShoppingProfile());
    expect(result.current.isOnboarded).toBe(false);
    expect(result.current.genderPreference).toBe('mens');
    expect(result.current.categoryPreferences).toEqual(['tops', 'shoes']);
    expect(result.current.toSearchFilters()).toMatchObject({ gender: 'mens', category: null, stores: ['Nike'], priceMin: 5, priceMax: 50 });
  });

  it('is onboarded when onboarded_at is set', async () => {
    setup({ ...base, onboarded_at: '2026-12-21T00:00:00Z', gender_preference: null, category_preferences: null, price_min: null, price_max: null });
    const { result } = await renderHook(() => useShoppingProfile());
    expect(result.current.isOnboarded).toBe(true);
    expect(result.current.categoryPreferences).toEqual([]);
    expect(result.current.toSearchFilters().gender).toBeNull();
  });

  it('saves the right columns for the own row, then reloads the profile', async () => {
    setup({ ...base, onboarded_at: null });
    const { update, eq } = mockUpdate({ data: [{ id: 'u1' }], error: null });
    const { result } = await renderHook(() => useShoppingProfile());
    let out: { error: Error | null } | undefined;
    await act(async () => {
      out = await result.current.saveShoppingProfile({ genderPreference: 'womens', shoppingFor: [], sizePreferences: null, categoryPreferences: ['dresses'], priceMin: 10, priceMax: 70 });
    });
    expect(out?.error).toBeNull();
    expect(supabase.from).toHaveBeenCalledWith('profiles');
    expect(update).toHaveBeenCalledWith({
      onboarded_at: expect.any(String),
      gender_preference: 'womens',
      category_preferences: ['dresses'],
      price_min: 10,
      price_max: 70,
      shopping_for: [],
      size_preferences: null,
    });
    expect(eq).toHaveBeenCalledWith('id', 'u1');
    expect(refreshProfile).toHaveBeenCalledTimes(1);
  });

  it('returns the error and does not reload when the request fails', async () => {
    setup({ ...base, onboarded_at: null });
    mockUpdate({ error: { message: 'denied' } });
    const { result } = await renderHook(() => useShoppingProfile());
    let out: { error: Error | null } | undefined;
    await act(async () => {
      out = await result.current.saveShoppingProfile({ genderPreference: null, shoppingFor: [], sizePreferences: null, categoryPreferences: [], priceMin: null, priceMax: null });
    });
    expect(out?.error?.message).toBe('denied');
    expect(refreshProfile).not.toHaveBeenCalled();
  });

  it('returns an error when no row was updated', async () => {
    setup({ ...base, onboarded_at: null });
    mockUpdate({ data: [], error: null });
    const { result } = await renderHook(() => useShoppingProfile());
    let out: { error: Error | null } | undefined;
    await act(async () => {
      out = await result.current.saveShoppingProfile({ genderPreference: null, shoppingFor: [], sizePreferences: null, categoryPreferences: [], priceMin: null, priceMax: null });
    });
    expect(out?.error?.message).toBe('Profile not found.');
    expect(refreshProfile).not.toHaveBeenCalled();
  });

  it('returns a thrown network error', async () => {
    setup({ ...base, onboarded_at: null });
    mockUpdate(new Error('network down'));
    const { result } = await renderHook(() => useShoppingProfile());
    let out: { error: Error | null } | undefined;
    await act(async () => {
      out = await result.current.saveShoppingProfile({ genderPreference: null, shoppingFor: [], sizePreferences: null, categoryPreferences: [], priceMin: null, priceMax: null });
    });
    expect(out?.error?.message).toBe('network down');
  });
});
