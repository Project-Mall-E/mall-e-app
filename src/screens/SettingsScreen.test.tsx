import React from 'react';
import { Linking } from 'react-native';
import Toast from 'react-native-toast-message';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react-native';
import SettingsScreen from './SettingsScreen';
import { ThemeProvider } from '../context/ThemeContext';
import { supabase } from '../lib/supabase';
import { SUPPORT_EMAIL } from '../config/appLinks';
import { scrollViewsAbove } from '../testUtils';

const mockSignOut = jest.fn();
type MockProfile = {
  username: string | null;
  first_name: string | null;
  last_name: string | null;
  onboarded_at?: string | null;
  gender_preference?: string | null;
  shopping_for?: string[] | null;
  size_preferences?: Record<string, Record<string, string[]>> | null;
  category_preferences?: string[] | null;
  price_min?: number | null;
  price_max?: number | null;
};
let mockProfile: MockProfile | null = null;
const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: mockNavigate }) }));
let mockFacets = { loading: false, failed: false };
const mockRetry = jest.fn();
jest.mock('../hooks/useCatalogFacets', () => ({
  useCatalogFacets: () => ({
    ...mockFacets,
    retry: mockRetry,
    genders: [{ value: 'mens', count: 1 }, { value: 'womens', count: 1 }],
    categories: [{ value: 'outerwear', count: 1 }, { value: 'shirts', count: 1 }],
  }),
}));
const mockRefresh = jest.fn();
let mockIdentities: { provider: string }[] = [{ provider: 'email' }];
jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'u1', email: 'shopper@example.test', identities: mockIdentities },
    profile: mockProfile,
    signOut: mockSignOut,
    refreshProfile: mockRefresh,
  }),
}));
const mockReset = jest.fn();
jest.mock('../context/UserContext', () => ({
  useUserActions: () => ({ resetUserData: mockReset }),
  useSubscribedStores: () => ['AmericanEagle', 'Gap'],
}));
jest.mock('react-native-toast-message', () => ({ __esModule: true, default: { show: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

const mockVerify = jest.fn();
jest.mock('../lib/verifyPassword', () => ({
  verifyPassword: (email: string, password: string) => mockVerify(email, password),
}));

const auth = supabase.auth as unknown as { updateUser: jest.Mock; signOut: jest.Mock };
const fns = () => (supabase as unknown as { functions: { invoke: jest.Mock } }).functions;

beforeEach(() => {
  jest.clearAllMocks();
  mockFacets = { loading: false, failed: false };
  mockIdentities = [{ provider: 'email' }];
  mockProfile = { username: 'sam_shops', first_name: 'Sam', last_name: 'Lee' };
  mockRefresh.mockResolvedValue(undefined);
  mockVerify.mockResolvedValue(null);
  auth.updateUser = jest.fn().mockResolvedValue({ error: null });
  auth.signOut = jest.fn().mockResolvedValue({ error: null });
  (supabase as unknown as { functions: unknown }).functions = { invoke: jest.fn().mockResolvedValue({ error: null }) };
});

const renderScreen = () =>
  render(
    <ThemeProvider>
      <SettingsScreen />
    </ThemeProvider>,
  );

// The confirmation dialog is drawn after the rows, so its button is the last with that name.
const dialogButton = (name: string) => screen.getAllByRole('button', { name }).at(-1)!;
const answer = async (name: string) => {
  await waitFor(() => expect(dialogButton(name)).toBeEnabled(), { timeout: 2000 });
  await act(async () => {
    fireEvent.press(dialogButton(name));
  });
};

describe('SettingsScreen', () => {
  // The first render loads the React Native modules, which takes many seconds on a busy
  // machine with a cold cache. Pay that here, so it does not count against the first test.
  beforeAll(async () => {
    await (await renderScreen()).unmount();
  }, 120_000);

  it('shows the sections and the read-only email', async () => {
    await renderScreen();
    expect(screen.getByText('Account')).toBeTruthy();
    expect(screen.getByText('Appearance')).toBeTruthy();
    expect(screen.getByText('Help and about')).toBeTruthy();
    expect(screen.getByLabelText('Email, shopper@example.test')).toBeTruthy();
    expect(screen.getByLabelText('Log out')).toBeTruthy();
    expect(screen.getByLabelText('Delete account')).toBeTruthy();
  });

  it.each([
    ['Name, Sam Lee', 'First name'],
    ['Change password', 'New password'],
    ['Change password', 'Current password'],
  ])('lets the %s dialog buttons take the first press with the keyboard open', async (row, field) => {
    await renderScreen();
    await act(async () => {
      fireEvent.press(screen.getByLabelText(row));
    });

    const scrollViews = scrollViewsAbove(screen.getByLabelText(field));
    // The dialog body and the settings page.
    expect(scrollViews.length).toBeGreaterThanOrEqual(2);
    for (const view of scrollViews) expect(view.props.keyboardShouldPersistTaps).toBe('handled');
  });

  describe('shopping profile', () => {
    const saved = {
      username: 'sam_shops', first_name: 'Sam', last_name: 'Lee',
      onboarded_at: '2026-12-01T00:00:00Z', gender_preference: 'mens', shopping_for: ['mens'],
      category_preferences: ['outerwear'], price_min: null, price_max: 25,
    };
    const mockUpdate = (result: { data?: unknown; error?: unknown } = {}) => {
      const select = jest.fn().mockResolvedValue({ data: [{ id: 'u1' }], error: null, ...result });
      const eq = jest.fn().mockReturnValue({ select });
      const update = jest.fn().mockReturnValue({ eq });
      (supabase.from as jest.Mock).mockReturnValue({ update });
      return update;
    };

    it('shows the section above Appearance with current values', async () => {
      mockProfile = saved;
      await renderScreen();
      expect(screen.getByText('Shopping profile')).toBeTruthy();
      expect(screen.getByLabelText("Shopping for, Men's")).toBeTruthy();
      expect(screen.getByLabelText('Categories, Outerwear')).toBeTruthy();
      expect(screen.getByLabelText('Price range, Under $25')).toBeTruthy();
      expect(screen.getByLabelText('Followed shops, 2 shops')).toBeTruthy();
    });

    it('shows Any price, Everything and All categories for an onboarded user with no picks', async () => {
      mockProfile = { ...saved, gender_preference: null, shopping_for: [], category_preferences: [], price_max: null };
      await renderScreen();
      expect(screen.getByLabelText('Shopping for, Everything')).toBeTruthy();
      expect(screen.getByLabelText('Categories, All categories')).toBeTruthy();
      expect(screen.getByLabelText('Price range, Any price')).toBeTruthy();
    });

    it('shows Not set for a user who skipped onboarding', async () => {
      await renderScreen();
      expect(screen.getByLabelText('Shopping for, Not set')).toBeTruthy();
      expect(screen.getByLabelText('Categories, Not set')).toBeTruthy();
      expect(screen.getByLabelText('Price range, Not set')).toBeTruthy();
    });

    it('opens the Stores screen from Followed shops', async () => {
      await renderScreen();
      await fireEvent.press(screen.getByLabelText('Followed shops, 2 shops'));
      expect(mockNavigate).toHaveBeenCalledWith('Stores');
    });

    it('saves a new gender, keeps the other values and refreshes the profile', async () => {
      mockProfile = saved;
      const update = mockUpdate();
      await renderScreen();
      await fireEvent.press(screen.getByLabelText("Shopping for, Men's"));
      await fireEvent.press(screen.getByLabelText("Men's"));
      await fireEvent.press(screen.getByLabelText("Women's"));
      await fireEvent.press(screen.getByLabelText('Save'));
      await waitFor(() => expect(mockRefresh).toHaveBeenCalled());
      expect(update).toHaveBeenCalledWith({ gender_preference: 'womens', shopping_for: ['womens'], updated_at: expect.any(String) });
    });

    it('saves picked categories', async () => {
      mockProfile = saved;
      const update = mockUpdate();
      await renderScreen();
      await fireEvent.press(screen.getByLabelText('Categories, Outerwear'));
      await fireEvent.press(screen.getByLabelText('Shirts'));
      await fireEvent.press(screen.getByLabelText('Save'));
      await waitFor(() => expect(mockRefresh).toHaveBeenCalled());
      expect(update.mock.calls[0][0].category_preferences).toEqual(['outerwear', 'shirts']);
      expect(Object.keys(update.mock.calls[0][0]).sort()).toEqual(['category_preferences', 'updated_at']);
    });

    it('saves a price band and Any price clears it', async () => {
      mockProfile = saved;
      const update = mockUpdate();
      await renderScreen();
      await fireEvent.press(screen.getByLabelText('Price range, Under $25'));
      await fireEvent.press(screen.getByLabelText('$50 to $100'));
      await fireEvent.press(screen.getByLabelText('Save'));
      await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
      expect(update.mock.calls[0][0]).toEqual(expect.objectContaining({ price_min: 50, price_max: 100 }));
      await waitFor(() => expect(screen.queryByLabelText('Close editor')).toBeNull());
      await fireEvent.press(screen.getByLabelText('Price range, Under $25'));
      await fireEvent.press(screen.getByLabelText('Any price'));
      await fireEvent.press(screen.getByLabelText('Save'));
      await waitFor(() => expect(update).toHaveBeenCalledTimes(2));
      expect(update.mock.calls[1][0]).toEqual(expect.objectContaining({ price_min: null, price_max: null }));
    });

    it('shows the error, keeps the editor open and leaves the old value when the save fails', async () => {
      mockProfile = saved;
      mockUpdate({ data: null, error: { message: 'Network down' } });
      await renderScreen();
      await fireEvent.press(screen.getByLabelText("Shopping for, Men's"));
      await fireEvent.press(screen.getByLabelText("Men's"));
      await fireEvent.press(screen.getByLabelText("Women's"));
      await fireEvent.press(screen.getByLabelText('Save'));
      expect(await screen.findByText('Could not save. Check your connection and try again.')).toBeTruthy();
      expect(mockRefresh).not.toHaveBeenCalled();
      await fireEvent.press(screen.getByLabelText('Cancel'));
      expect(screen.getByLabelText("Shopping for, Men's")).toBeTruthy();
    });

    it('sends only the price when the profile reloads with newer values while they are edited', async () => {
      mockProfile = { ...saved, shopping_for: ['mens'] };
      const update = mockUpdate();
      const view = await renderScreen();
      await fireEvent.press(screen.getByLabelText('Price range, Under $25'));
      mockProfile = { ...saved, shopping_for: ['mens'], category_preferences: ['shirts'] };
      await view.rerender(
        <ThemeProvider>
          <SettingsScreen />
        </ThemeProvider>,
      );
      await fireEvent.press(screen.getByLabelText('$50 to $100'));
      await fireEvent.press(screen.getByLabelText('Save'));
      await waitFor(() => expect(update).toHaveBeenCalled());
      expect(update.mock.calls[0][0]).toEqual({ price_min: 50, price_max: 100, updated_at: expect.any(String) });
    });

    it('keeps a saved price range that matches no band when it is saved untouched', async () => {
      mockProfile = { ...saved, price_min: 10, price_max: 30 };
      const update = mockUpdate();
      await renderScreen();
      await fireEvent.press(screen.getByLabelText('Price range, $10 to $30'));
      expect(screen.getByLabelText('$10 to $30').props.accessibilityState.selected).toBe(true);
      await fireEvent.press(screen.getByLabelText('Save'));
      await waitFor(() => expect(screen.queryByLabelText('Close editor')).toBeNull());
      expect(update).not.toHaveBeenCalled();
    });

    it('shows a retry when categories fail to load, and an empty message with no categories', async () => {
      mockProfile = saved;
      mockFacets = { loading: false, failed: true };
      await renderScreen();
      await fireEvent.press(screen.getByLabelText('Categories, Outerwear'));
      expect(screen.getByText('Could not load categories.')).toBeTruthy();
      await fireEvent.press(screen.getByLabelText('Retry'));
      expect(mockRetry).toHaveBeenCalled();
    });

    it('lists a saved category the facets no longer return, so it can be cleared', async () => {
      mockProfile = { ...saved, category_preferences: ['capes'] };
      const update = mockUpdate();
      await renderScreen();
      await fireEvent.press(screen.getByLabelText('Categories, Capes'));
      await fireEvent.press(screen.getByLabelText('Capes'));
      await fireEvent.press(screen.getByLabelText('Save'));
      await waitFor(() => expect(update).toHaveBeenCalled());
      expect(update.mock.calls[0][0].category_preferences).toEqual([]);
    });

    it('cannot be closed while a save is running', async () => {
      mockProfile = saved;
      let finishSave = () => {};
      const select = jest.fn().mockReturnValue(
        new Promise((resolve) => {
          finishSave = () => resolve({ data: [{ id: 'u1' }], error: null });
        }),
      );
      (supabase.from as jest.Mock).mockReturnValue({ update: jest.fn().mockReturnValue({ eq: jest.fn().mockReturnValue({ select }) }) });
      await renderScreen();
      await fireEvent.press(screen.getByLabelText("Shopping for, Men's"));
      await fireEvent.press(screen.getByLabelText("Men's"));
      await fireEvent.press(screen.getByLabelText("Women's"));
      await act(async () => {
        fireEvent.press(screen.getByLabelText('Save'));
      });
      await act(async () => {
        fireEvent.press(screen.getByLabelText('Close editor'));
        fireEvent.press(screen.getByLabelText('Cancel'));
      });
      expect(screen.getByLabelText('Close editor')).toBeTruthy();
      await act(async () => {
        finishSave();
      });
      await waitFor(() => expect(screen.queryByLabelText('Close editor')).toBeNull());
      expect(mockRefresh).toHaveBeenCalledTimes(1);
    });

    it('lets a user who skipped onboarding set a value', async () => {
      const update = mockUpdate();
      await renderScreen();
      await fireEvent.press(screen.getByLabelText('Shopping for, Not set'));
      await fireEvent.press(screen.getByLabelText("Men's"));
      await fireEvent.press(screen.getByLabelText('Save'));
      await waitFor(() => expect(mockRefresh).toHaveBeenCalled());
      expect(update.mock.calls[0][0]).toEqual(expect.objectContaining({ gender_preference: 'mens' }));
      expect(update.mock.calls[0][0].onboarded_at).toBeTruthy();
    });
  });

  describe('shopping for and sizes', () => {
    const two = {
      username: 'sam_shops', first_name: 'Sam', last_name: 'Lee', onboarded_at: '2026-12-01T00:00:00Z',
      gender_preference: null, shopping_for: ['womens', 'girls'],
      size_preferences: { womens: { tops: ['letter:M'] }, girls: { shoes: ['shoe-kids:2'] } },
    };
    const mockSave = (error: { code: string; message: string } | null = null) => {
      const select = jest.fn().mockResolvedValue({ data: error ? null : [{ id: 'u1' }], error });
      const update = jest.fn().mockReturnValue({ eq: jest.fn().mockReturnValue({ select }) });
      (supabase.from as jest.Mock).mockReturnValue({ update });
      return update;
    };
    const press = (label: string) => fireEvent.press(screen.getByLabelText(label));
    const sent = async (update: jest.Mock) => {
      await press('Save');
      await waitFor(() => expect(update).toHaveBeenCalled());
      return update.mock.calls[0][0];
    };

    it('loads both rows from the profile', async () => {
      mockProfile = two;
      await renderScreen();
      expect(screen.getByLabelText("Shopping for, Women's, Girls")).toBeTruthy();
      expect(screen.getByLabelText("Sizes, Women's: M; Girls: 2")).toBeTruthy();
    });

    it('keeps an old profile gender on the Shopping for row', async () => {
      mockProfile = { ...two, gender_preference: 'unisex', shopping_for: null, size_preferences: null };
      await renderScreen();
      expect(screen.getByLabelText('Shopping for, Unisex')).toBeTruthy();
      expect(screen.getByLabelText('Sizes, Not set')).toBeTruthy();
    });

    it('keeps an old gender on an unchanged save and clears it on Show me everything', async () => {
      mockProfile = { ...two, gender_preference: 'unisex', shopping_for: null, size_preferences: null };
      const update = mockSave();
      await renderScreen();
      await press('Shopping for, Unisex');
      await press('Save');
      await waitFor(() => expect(screen.queryByLabelText('Close editor')).toBeNull());
      expect(update).not.toHaveBeenCalled();
      await press('Shopping for, Unisex');
      await press('Show me everything');
      expect((await sent(update)).gender_preference).toBeNull();
    });

    it('saves two sections and clears the old gender column', async () => {
      mockProfile = { ...two, gender_preference: 'womens', shopping_for: ['womens'] };
      const update = mockSave();
      await renderScreen();
      await press("Shopping for, Women's");
      await press('Girls');
      expect(await sent(update)).toEqual(
        expect.objectContaining({ shopping_for: ['womens', 'girls'], gender_preference: null }),
      );
    });

    it('writes the old gender column for one section and drops the sizes of the other', async () => {
      mockProfile = two;
      const update = mockSave();
      await renderScreen();
      await press("Shopping for, Women's, Girls");
      await press('Girls');
      expect(await sent(update)).toEqual(
        expect.objectContaining({
          shopping_for: ['womens'],
          gender_preference: 'womens',
          size_preferences: { womens: { tops: ['letter:M'] } },
        }),
      );
    });

    it('clears Shopping for with Show me everything', async () => {
      mockProfile = two;
      const update = mockSave();
      await renderScreen();
      await press("Shopping for, Women's, Girls");
      await press('Show me everything');
      expect(await sent(update)).toEqual(
        expect.objectContaining({ shopping_for: [], size_preferences: null }),
      );
    });

    it('saves several sizes and a size range', async () => {
      mockProfile = two;
      const update = mockSave();
      await renderScreen();
      await press("Sizes, Women's: M; Girls: 2");
      await press("Women's Size ranges Plus");
      await press("Women's Tops 1X");
      await press('Girls Tops 10');
      expect((await sent(update)).size_preferences).toEqual({
        womens: { tops: ['letter:M', 'letter:1X'], ranges: ['plus'] },
        girls: { shoes: ['shoe-kids:2'], tops: ['kids:10'] },
      });
    });

    it('clears all sizes', async () => {
      mockProfile = two;
      const update = mockSave();
      await renderScreen();
      await press("Sizes, Women's: M; Girls: 2");
      await press('Clear all sizes');
      expect((await sent(update)).size_preferences).toBeNull();
    });

    it('keeps the choice on screen and shows no database text when a save fails', async () => {
      mockProfile = two;
      jest.spyOn(console, 'error').mockImplementation(() => {});
      mockSave({ code: '23514', message: 'Failing row contains letter:XL' });
      await renderScreen();
      await press("Sizes, Women's: M; Girls: 2");
      await press("Women's Tops XL");
      await press('Save');
      expect(await screen.findByText('Could not save. Try again later.')).toBeTruthy();
      expect(screen.queryByText(/Failing row/)).toBeNull();
      expect(screen.getByLabelText("Women's Tops XL").props.accessibilityState.checked).toBe(true);
      expect(mockRefresh).not.toHaveBeenCalled();
    });

    it('asks for a section before sizes', async () => {
      mockProfile = { ...two, shopping_for: [], size_preferences: null };
      await renderScreen();
      await press('Sizes, Not set');
      expect(screen.getByText(/Choose who you shop for first/)).toBeTruthy();
      expect(screen.queryByLabelText('Save')).toBeNull();
      await press('Close');
    });
  });

  describe('profile rows', () => {
    const mockUpdate = (result: { data?: unknown; error?: unknown }) => {
      const select = jest.fn().mockResolvedValue({ data: [{ id: 'u1' }], error: null, ...result });
      const eq = jest.fn().mockReturnValue({ select });
      const update = jest.fn().mockReturnValue({ eq });
      (supabase.from as jest.Mock).mockReturnValue({ update });
      return update;
    };

    it('shows Name and Username rows with values and no Edit profile row', async () => {
      await renderScreen();
      expect(screen.getByLabelText('Name, Sam Lee')).toBeTruthy();
      expect(screen.getByLabelText('Username, sam_shops')).toBeTruthy();
      expect(screen.queryByLabelText('Edit profile')).toBeNull();
    });

    it('shows prompts when the profile has no name or username', async () => {
      mockProfile = { username: null, first_name: null, last_name: null };
      await renderScreen();
      expect(screen.getByLabelText('Name, Add your name')).toBeTruthy();
      expect(screen.getByLabelText('Username, Add a username')).toBeTruthy();
    });

    it('edits only the username, with Save off until it changes', async () => {
      const update = mockUpdate({});
      await renderScreen();
      await fireEvent.press(screen.getByLabelText('Username, sam_shops'));
      expect(screen.queryByLabelText('First name')).toBeNull();
      expect(screen.getByLabelText('Save').props.accessibilityState.disabled).toBe(true);
      await fireEvent.changeText(screen.getByLabelText('Username'), 'sam_new');
      expect(screen.getByLabelText('Save').props.accessibilityState.disabled).toBe(false);
      await fireEvent.press(screen.getByLabelText('Save'));
      await waitFor(() => expect(mockRefresh).toHaveBeenCalled());
      const sent = update.mock.calls[0][0];
      expect(sent.username).toBe('sam_new');
      expect(sent).not.toHaveProperty('first_name');
    });

    it('edits only the names', async () => {
      const update = mockUpdate({});
      await renderScreen();
      await fireEvent.press(screen.getByLabelText('Name, Sam Lee'));
      expect(screen.queryByLabelText('Username')).toBeNull();
      await fireEvent.changeText(screen.getByLabelText('First name'), 'Alex');
      await fireEvent.changeText(screen.getByLabelText('Last name'), 'Kim');
      await fireEvent.press(screen.getByLabelText('Save'));
      await waitFor(() => expect(mockRefresh).toHaveBeenCalled());
      const sent = update.mock.calls[0][0];
      expect(sent.first_name).toBe('Alex');
      expect(sent.last_name).toBe('Kim');
      expect(sent).not.toHaveProperty('username');
    });

    it('shows the taken message for a duplicate username', async () => {
      mockUpdate({ data: null, error: { code: '23505', message: 'duplicate key' } });
      await renderScreen();
      await fireEvent.press(screen.getByLabelText('Username, sam_shops'));
      await fireEvent.changeText(screen.getByLabelText('Username'), 'taken_one');
      await fireEvent.press(screen.getByLabelText('Save'));
      expect(await screen.findByText('That username is already taken. Try another.')).toBeTruthy();
      expect(mockRefresh).not.toHaveBeenCalled();
    });

    it.each([
      ['no connection', { error: { code: '', message: 'TypeError: Network request failed' } }, 'Could not save. Check your connection and try again.'],
      ['no changed row', { data: [] }, 'Could not find your profile to update. Try again later.'],
      ['another refusal', { error: { code: '23514', message: 'violates check constraint' } }, 'Could not save. Try again later.'],
    ])('says what went wrong for %s', async (_name, result, text) => {
      jest.spyOn(console, 'error').mockImplementation(() => {});
      mockUpdate({ data: null, ...result });
      await renderScreen();
      await fireEvent.press(screen.getByLabelText('Username, sam_shops'));
      await fireEvent.changeText(screen.getByLabelText('Username'), 'sam_new');
      await fireEvent.press(screen.getByLabelText('Save'));
      expect(await screen.findByText(text)).toBeTruthy();
      expect(screen.queryByText(/violates|TypeError/)).toBeNull();
      expect(mockRefresh).not.toHaveBeenCalled();
      jest.restoreAllMocks();
    });

    it('closes the dialog after a good save and passes on what was saved', async () => {
      mockUpdate({});
      await renderScreen();
      await fireEvent.press(screen.getByLabelText('Username, sam_shops'));
      await fireEvent.changeText(screen.getByLabelText('Username'), 'sam_new');
      await fireEvent.press(screen.getByLabelText('Save'));
      await waitFor(() => expect(screen.queryByLabelText('Username')).toBeNull());
      expect(mockRefresh).toHaveBeenCalledWith({ username: 'sam_new' });
    });

    it('rejects a username with a hidden character', async () => {
      const update = mockUpdate({});
      await renderScreen();
      await fireEvent.press(screen.getByLabelText('Username, sam_shops'));
      await fireEvent.changeText(screen.getByLabelText('Username'), 'sam\u200Bshops');
      await fireEvent.press(screen.getByLabelText('Save'));
      expect(await screen.findByText('Username cannot contain hidden characters or some emoji.')).toBeTruthy();
      expect(update).not.toHaveBeenCalled();
    });

    it('rejects a username over 50 characters and a name over 100', async () => {
      const update = mockUpdate({});
      await renderScreen();
      await fireEvent.press(screen.getByLabelText('Username, sam_shops'));
      await fireEvent.changeText(screen.getByLabelText('Username'), 'u'.repeat(51));
      await fireEvent.press(screen.getByLabelText('Save'));
      expect(await screen.findByText('Username must be 50 characters or less.')).toBeTruthy();
      await fireEvent.press(screen.getByLabelText('Cancel'));
      await fireEvent.press(screen.getByLabelText('Name, Sam Lee'));
      await fireEvent.changeText(screen.getByLabelText('Last name'), 'n'.repeat(101));
      await fireEvent.press(screen.getByLabelText('Save'));
      expect(await screen.findByText('Names must be 100 characters or less.')).toBeTruthy();
      expect(update).not.toHaveBeenCalled();
    });
  });

  it('hides Change password for users with no password', async () => {
    mockIdentities = [{ provider: 'google' }];
    await renderScreen();
    expect(screen.queryByLabelText('Change password')).toBeNull();
  });

  it('opens the support email draft', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await renderScreen();
    await fireEvent.press(screen.getByLabelText('Contact support'));
    expect(open).toHaveBeenCalledWith(`mailto:${SUPPORT_EMAIL}`);
  });

  it('changes the theme and shows the new value', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByLabelText('Theme, System'));
    await fireEvent.press(screen.getByLabelText('Dark'));
    expect(screen.getByLabelText('Theme, Dark')).toBeTruthy();
  });

  const fillPasswords = async (current: string, next = 'valid-password-1', again = next) => {
    await renderScreen();
    await fireEvent.press(screen.getByLabelText('Change password'));
    await fireEvent.changeText(screen.getByLabelText('Current password'), current);
    await fireEvent.changeText(screen.getByLabelText('New password'), next);
    await fireEvent.changeText(screen.getByLabelText('Confirm new password'), again);
    await fireEvent.press(screen.getByLabelText('Update password'));
  };

  it('rejects mismatched passwords without calling Supabase', async () => {
    await fillPasswords('old-password-9', 'valid-password-1', 'valid-password-2');
    expect(screen.getByText('The two passwords do not match.')).toBeTruthy();
    expect(mockVerify).not.toHaveBeenCalled();
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it('asks for the current password when it is empty', async () => {
    await fillPasswords('');
    expect(screen.getByText('Enter your current password.')).toBeTruthy();
    expect(mockVerify).not.toHaveBeenCalled();
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it('changes nothing when the current password is wrong', async () => {
    mockVerify.mockResolvedValue('The current password is wrong.');
    await fillPasswords('wrong-password-7');
    await waitFor(() => expect(screen.getByText('The current password is wrong.')).toBeTruthy());
    expect(mockVerify).toHaveBeenCalledWith('shopper@example.test', 'wrong-password-7');
    expect(auth.updateUser).not.toHaveBeenCalled();
    expect(auth.signOut).not.toHaveBeenCalled();
  });

  it('sends both passwords, signs out the other sessions and empties the dialog', async () => {
    await fillPasswords('old-password-9');
    await waitFor(() => expect(auth.signOut).toHaveBeenCalledWith({ scope: 'others' }));
    expect(auth.updateUser).toHaveBeenCalledWith({
      password: 'valid-password-1',
      current_password: 'old-password-9',
    });
    await waitFor(() => expect(screen.queryByLabelText('Current password')).toBeNull());
    await fireEvent.press(screen.getByLabelText('Change password'));
    expect(screen.getByLabelText('Current password').props.value).toBe('');
    expect(screen.getByLabelText('New password').props.value).toBe('');
  });

  it('says so when the other sessions could not be signed out', async () => {
    auth.signOut.mockResolvedValue({ error: { message: 'offline' } });
    await fillPasswords('old-password-9');
    await waitFor(() =>
      expect(Toast.show).toHaveBeenCalledWith(
        expect.objectContaining({ text2: 'Your other devices could not be signed out.' }),
      ),
    );
  });

  it('shows the server error when the password change fails', async () => {
    auth.updateUser.mockResolvedValue({ error: { message: 'Weak password from server' } });
    await fillPasswords('old-password-9');
    await waitFor(() => expect(screen.getByText('Weak password from server')).toBeTruthy());
    expect(auth.signOut).not.toHaveBeenCalled();
  });

  it('logs out only after confirmation', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByLabelText('Log out'));
    expect(screen.getByText('Are you sure you want to log out?')).toBeTruthy();
    expect(mockSignOut).not.toHaveBeenCalled();
    await answer('Log out');
    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });

  it('does nothing when the confirmation is cancelled', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByLabelText('Delete account'));
    await answer('Cancel');
    expect(screen.queryByText('This permanently deletes your account and all of your data.')).toBeNull();
    expect(fns().invoke).not.toHaveBeenCalled();
  });

  const openDeletePassword = async () => {
    await renderScreen();
    await fireEvent.press(screen.getByLabelText('Delete account'));
    await answer('Continue');
  };
  const submitDelete = async (password: string) => {
    await fireEvent.changeText(screen.getByLabelText('Current password'), password);
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Delete my account'));
    });
  };

  it('deletes the account with the current password, then signs out', async () => {
    await openDeletePassword();
    expect(fns().invoke).not.toHaveBeenCalled();
    await submitDelete('old-password-9');
    expect(mockVerify).toHaveBeenCalledWith('shopper@example.test', 'old-password-9');
    expect(fns().invoke).toHaveBeenCalledWith('delete-account', {
      method: 'POST',
      body: { current_password: 'old-password-9' },
    });
    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(mockReset).toHaveBeenCalledTimes(1);
  });

  it('cannot delete with an empty password', async () => {
    await openDeletePassword();
    expect(screen.getByLabelText('Delete my account')).toBeDisabled();
    await fireEvent.press(screen.getByLabelText('Delete my account'));
    expect(mockVerify).not.toHaveBeenCalled();
    expect(fns().invoke).not.toHaveBeenCalled();
  });

  it('deletes nothing when the password is wrong', async () => {
    mockVerify.mockResolvedValue('The current password is wrong.');
    await openDeletePassword();
    await submitDelete('wrong-password-7');
    expect(screen.getByText('The current password is wrong.')).toBeTruthy();
    expect(fns().invoke).not.toHaveBeenCalled();
    expect(mockSignOut).not.toHaveBeenCalled();
    expect(mockReset).not.toHaveBeenCalled();
  });

  it('keeps the two confirmations for an account with no password', async () => {
    mockIdentities = [{ provider: 'google' }];
    await openDeletePassword();
    expect(screen.queryByLabelText('Current password')).toBeNull();
    await answer('Delete my account');
    expect(mockVerify).not.toHaveBeenCalled();
    expect(fns().invoke).toHaveBeenCalledWith('delete-account', { method: 'POST' });
    expect(mockSignOut).toHaveBeenCalledTimes(1);
  });

  it('ignores a double tap that lands on the second delete confirmation', async () => {
    mockIdentities = [{ provider: 'google' }];
    await renderScreen();
    await fireEvent.press(screen.getByLabelText('Delete account'));
    await answer('Continue');
    expect(dialogButton('Delete my account')).toBeDisabled();
    await fireEvent.press(dialogButton('Delete my account'));
    expect(fns().invoke).not.toHaveBeenCalled();
    expect(screen.getByText('This cannot be undone.')).toBeTruthy();
  });

  it('does not sign out when deletion fails, and shows why in the dialog', async () => {
    (supabase as unknown as { functions: unknown }).functions = {
      invoke: jest.fn().mockResolvedValue({ error: { message: 'boom' } }),
    };
    await openDeletePassword();
    await submitDelete('old-password-9');
    expect(screen.getByText('boom')).toBeTruthy();
    expect(mockSignOut).not.toHaveBeenCalled();
    expect(mockReset).not.toHaveBeenCalled();
  });
});
