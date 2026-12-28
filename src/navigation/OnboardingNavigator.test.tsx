import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import OnboardingNavigator from './OnboardingNavigator';
import { Providers, TEST_USER_ID } from '../testUtils';

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));
const mockSave = jest.fn();
jest.mock('../hooks/useShoppingProfile', () => ({ useShoppingProfile: () => ({ saveShoppingProfile: mockSave, sizePreferences: null }) }));
jest.mock('../hooks/useStores', () => ({
  useStores: () => ({ stores: ['Nike', 'Zara'], loading: false, error: null, refetch: jest.fn() }),
}));
jest.mock('../hooks/useOnboardingFacets', () => ({
  useOnboardingFacets: () => ({
    genders: [{ value: 'mens', count: 1 }, { value: 'womens', count: 2 }],
    categories: [{ value: 'tops', count: 3 }, { value: 'shoes', count: 4 }],
  }),
}));

const press = (label: string) => fireEvent.press(screen.getByLabelText(label));
const mount = async () => {
  await render(<OnboardingNavigator />, { wrapper: Providers });
  await act(async () => {});
};
const stored = async () => JSON.parse((await AsyncStorage.getItem(`@mall_e_user_data:${TEST_USER_ID}`)) ?? '{}');

beforeEach(async () => {
  await AsyncStorage.clear();
  mockSave.mockReset();
  mockSave.mockResolvedValue({ error: null });
});

describe('OnboardingNavigator', () => {
  it('step 1 offers the facet genders and show everything', async () => {
    await mount();
    expect(screen.getByText("Men's")).toBeTruthy();
    expect(screen.getByText("Women's")).toBeTruthy();
    expect(screen.getByText('Show me everything')).toBeTruthy();
    expect(screen.queryByLabelText('Back')).toBeNull();
  });

  it('keeps Continue off on the shops step until one shop is picked', async () => {
    await mount();
    await press('Continue');
    expect(screen.getByText('Which shops do you like?')).toBeTruthy();
    expect(screen.getByLabelText('Continue').props.accessibilityState.disabled).toBe(true);
    await press('Zara');
    expect(screen.getByLabelText('Continue').props.accessibilityState.disabled).toBe(false);
  });

  it('Back returns to the previous step and keeps the picks', async () => {
    await mount();
    await press("Women's");
    await press('Continue');
    await press('Back');
    expect(screen.getByLabelText("Women's").props.accessibilityState.selected).toBe(true);
  });

  it('finishes with all picks: saves the profile and replaces the default store', async () => {
    await mount();
    await press("Women's");
    await press('Continue');
    await press('Nike');
    await press('Continue');
    await press('Shoes');
    await press('Under $25');
    await press('Continue');
    expect(screen.getByText(/change all of this in Settings and with the filters on Home/)).toBeTruthy();
    await press('Finish');
    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1));
    expect(mockSave).toHaveBeenCalledWith({
      genderPreference: 'womens',
      shoppingFor: ['womens'],
      sizePreferences: null,
      categoryPreferences: ['shoes'],
      priceMin: null,
      priceMax: 25,
    });
    await waitFor(async () => expect((await stored()).subscribedStores).toEqual(['Nike']));
  });

  it('Skip on the first step still saves, so onboarded_at is set', async () => {
    await mount();
    await press('Skip');
    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1));
    expect(mockSave).toHaveBeenCalledWith({ genderPreference: null,
 shoppingFor: [],
 sizePreferences: null, categoryPreferences: [], priceMin: null, priceMax: null });
  });

  it('shows an error and Retry when the save fails, and keeps the picks', async () => {
    mockSave.mockResolvedValueOnce({ error: new Error('boom') });
    await mount();
    await press('Continue');
    await press('Nike');
    await press('Skip');
    await waitFor(() => expect(screen.getByText(/Could not save your choices/)).toBeTruthy());
    expect(screen.getByLabelText('Continue')).toBeTruthy();
    await press('Retry');
    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.queryByText(/Could not save your choices/)).toBeNull());
    expect(screen.getByLabelText('Nike').props.accessibilityState.checked).toBe(true);
  });
});
