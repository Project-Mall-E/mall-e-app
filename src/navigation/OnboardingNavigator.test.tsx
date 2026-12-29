import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import OnboardingNavigator from './OnboardingNavigator';
import { Providers, TEST_USER_ID } from '../testUtils';
import { sizePromptKey } from '../lib/sizePromptKey';

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));
const mockSave = jest.fn();
jest.mock('../hooks/useShoppingProfile', () => ({ useShoppingProfile: () => ({ saveShoppingProfile: mockSave }) }));
jest.mock('../hooks/useStores', () => ({
  useStores: () => ({ stores: ['Nike', 'Zara'], loading: false, error: null, refetch: jest.fn() }),
}));
const loadedFacets = {
  categories: [{ value: 'tops', count: 3 }, { value: 'shoes', count: 4 }],
  loading: false,
  failed: false,
  retry: jest.fn(),
};
const mockFacets = jest.fn(() => loadedFacets);
jest.mock('../hooks/useOnboardingFacets', () => ({ useOnboardingFacets: () => mockFacets() }));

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
  mockFacets.mockReturnValue(loadedFacets);
});

describe('OnboardingNavigator', () => {
  const checked = (label: string) => screen.getByLabelText(label).props.accessibilityState.checked;

  it('step 1 offers the fixed sections, with show everything picked', async () => {
    await mount();
    for (const label of ["Women's", "Men's", 'Girls', 'Boys', 'Toddler', 'Baby']) expect(checked(label)).toBe(false);
    expect(screen.getByLabelText('Show me everything').props.accessibilityState.selected).toBe(true);
    expect(screen.getByText('Step 1 of 4')).toBeTruthy();
    expect(screen.queryByLabelText('Back')).toBeNull();
  });

  it('accepts several sections, and Show me everything clears them and their sizes', async () => {
    await mount();
    await press("Women's");
    await press('Girls');
    expect(checked("Women's")).toBe(true);
    expect(checked('Girls')).toBe(true);
    await press('Continue');
    await press("Women's Tops M");
    await press('Back');
    await press('Show me everything');
    expect(checked("Women's")).toBe(false);
    expect(checked('Girls')).toBe(false);
    await press('Continue');
    expect(screen.getByText('Which shops do you like?')).toBeTruthy();
    await press('Back');
    await press("Women's");
    await press('Continue');
    expect(checked("Women's Tops M")).toBe(false);
  });

  it('asks for the sizes of one chosen section only, ranges first', async () => {
    await mount();
    await press("Men's");
    expect(screen.getByText('Step 1 of 5')).toBeTruthy();
    await press('Continue');
    expect(screen.getByText('What are your sizes?')).toBeTruthy();
    expect(screen.getByText(/This step is optional/)).toBeTruthy();
    expect(screen.getByRole('header', { name: "Men's" })).toBeTruthy();
    expect(screen.queryByRole('header', { name: "Women's" })).toBeNull();
    const labels = screen.getAllByRole('checkbox').map((node) => node.props.accessibilityLabel);
    expect(labels[0]).toBe("Men's Size ranges Big & tall");
  });

  it('saves the sizes of two sections and no gender', async () => {
    await mount();
    await press('Girls');
    await press("Men's");
    await press('Continue');
    await press("Men's Tops M");
    await press('Girls Tops 8');
    await press('Continue');
    await press('Skip');
    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1));
    expect(mockSave).toHaveBeenCalledWith({
      genderPreference: null,
      shoppingFor: ['mens', 'girls'],
      sizePreferences: { mens: { tops: ['letter:M'] }, girls: { tops: ['kids:8'] } },
      categoryPreferences: [],
      priceMin: null,
      priceMax: null,
    });
  });

  it('Skip sizes saves no size and goes to the next step without saving', async () => {
    await mount();
    await press("Women's");
    await press('Continue');
    await press("Women's Tops L");
    await press('Skip sizes');
    expect(screen.getByText('Which shops do you like?')).toBeTruthy();
    expect(mockSave).not.toHaveBeenCalled();
    await press('Skip');
    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(1));
    expect(mockSave.mock.calls[0][0]).toMatchObject({ shoppingFor: ['womens'], sizePreferences: null });
    // Home does not ask for the sizes that were just skipped.
    expect(await AsyncStorage.getItem(sizePromptKey(TEST_USER_ID))).toBe('1');
  });

  it('Back keeps the sizes, and a removed section loses its own', async () => {
    await mount();
    await press("Women's");
    await press("Men's");
    await press('Continue');
    await press("Women's Tops S");
    await press("Men's Tops XL");
    await press('Continue');
    await press('Back');
    expect(checked("Women's Tops S")).toBe(true);
    await press('Back');
    await press("Men's");
    await press("Men's");
    await press('Continue');
    expect(checked("Women's Tops S")).toBe(true);
    expect(checked("Men's Tops XL")).toBe(false);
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
    expect(checked("Women's")).toBe(true);
  });

  it('finishes with all picks: saves the profile and replaces the default store', async () => {
    await mount();
    await press("Women's");
    await press('Continue');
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

  it('shows an error and Retry when the save fails, and saves the same picks again', async () => {
    mockSave.mockResolvedValueOnce({ error: new Error('boom') });
    await mount();
    await press("Men's");
    await press('Continue');
    await press("Men's Tops M");
    await press('Continue');
    await press('Nike');
    await press('Skip');
    await waitFor(() => expect(screen.getByText(/Could not save your choices/)).toBeTruthy());
    expect(screen.getByLabelText('Continue')).toBeTruthy();
    await press('Retry');
    await waitFor(() => expect(mockSave).toHaveBeenCalledTimes(2));
    expect(mockSave.mock.calls[1][0]).toEqual(mockSave.mock.calls[0][0]);
    expect(mockSave.mock.calls[1][0].sizePreferences).toEqual({ mens: { tops: ['letter:M'] } });
    await waitFor(() => expect(screen.queryByText(/Could not save your choices/)).toBeNull());
    expect(screen.getByLabelText('Nike').props.accessibilityState.checked).toBe(true);
  });

  const toPreferences = async () => {
    await mount();
    await press('Continue');
    await press('Nike');
    await press('Continue');
  };

  it('says the categories could not load, offers Retry, and still lets the user continue', async () => {
    const retry = jest.fn();
    mockFacets.mockReturnValue({ categories: [], loading: false, failed: true, retry });
    await toPreferences();
    expect(screen.getByText('Could not load categories.')).toBeTruthy();
    await press('Retry');
    expect(retry).toHaveBeenCalledTimes(1);
    await press('Continue');
    expect(screen.getByText('You are all set')).toBeTruthy();
  });

  it('shows that the categories are loading', async () => {
    mockFacets.mockReturnValue({ ...loadedFacets, categories: [], loading: true });
    await toPreferences();
    expect(screen.getByText('Categories')).toBeTruthy();
    expect(screen.getByLabelText('Loading categories')).toBeTruthy();
    expect(screen.queryByText('Could not load categories.')).toBeNull();
    expect(screen.getByLabelText('Continue').props.accessibilityState.disabled).toBe(false);
  });

  it('leaves the category part out when there are no categories', async () => {
    mockFacets.mockReturnValue({ ...loadedFacets, categories: [] });
    await toPreferences();
    expect(screen.getByText('Price range')).toBeTruthy();
    expect(screen.queryByText('Categories')).toBeNull();
    expect(screen.queryByLabelText('Loading categories')).toBeNull();
  });
});
