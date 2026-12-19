import React from 'react';
import { Alert, Linking } from 'react-native';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react-native';
import SettingsScreen from './SettingsScreen';
import { ThemeProvider } from '../context/ThemeContext';
import { supabase } from '../lib/supabase';
import { SUPPORT_EMAIL } from '../config/appLinks';

const mockSignOut = jest.fn();
let mockProfile: { username: string | null; first_name: string | null; last_name: string | null } | null = null;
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
jest.mock('../context/UserContext', () => ({ useUser: () => ({ resetUserData: mockReset }) }));
jest.mock('react-native-toast-message', () => ({ __esModule: true, default: { show: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

const auth = supabase.auth as unknown as { updateUser: jest.Mock };
const fns = () => (supabase as unknown as { functions: { invoke: jest.Mock } }).functions;

beforeEach(() => {
  jest.clearAllMocks();
  mockIdentities = [{ provider: 'email' }];
  mockProfile = { username: 'sam_shops', first_name: 'Sam', last_name: 'Lee' };
  mockRefresh.mockResolvedValue(undefined);
  auth.updateUser = jest.fn().mockResolvedValue({ error: null });
  (supabase as unknown as { functions: unknown }).functions = { invoke: jest.fn().mockResolvedValue({ error: null }) };
});

const renderScreen = () =>
  render(
    <ThemeProvider>
      <SettingsScreen />
    </ThemeProvider>,
  );

const pressAlertButton = (title: string) => {
  const call = (Alert.alert as jest.Mock).mock.calls.at(-1);
  const btn = call[2].find((b: { text: string }) => b.text === title);
  return btn.onPress();
};

describe('SettingsScreen', () => {
  it('shows the sections and the read-only email', async () => {
    await renderScreen();
    expect(screen.getByText('Account')).toBeTruthy();
    expect(screen.getByText('Appearance')).toBeTruthy();
    expect(screen.getByText('Help and about')).toBeTruthy();
    expect(screen.getByLabelText('Email, shopper@example.test')).toBeTruthy();
    expect(screen.getByLabelText('Log out')).toBeTruthy();
    expect(screen.getByLabelText('Delete account')).toBeTruthy();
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
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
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

  it('rejects mismatched passwords without calling Supabase', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByLabelText('Change password'));
    await fireEvent.changeText(screen.getByLabelText('New password'), 'valid-password-1');
    await fireEvent.changeText(screen.getByLabelText('Confirm new password'), 'valid-password-2');
    await fireEvent.press(screen.getByLabelText('Update password'));
    expect(screen.getByText('The two passwords do not match.')).toBeTruthy();
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it('changes the password with updateUser', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByLabelText('Change password'));
    await fireEvent.changeText(screen.getByLabelText('New password'), 'valid-password-1');
    await fireEvent.changeText(screen.getByLabelText('Confirm new password'), 'valid-password-1');
    await fireEvent.press(screen.getByLabelText('Update password'));
    await waitFor(() => expect(auth.updateUser).toHaveBeenCalledWith({ password: 'valid-password-1' }));
  });

  it('shows the server error when the password change fails', async () => {
    auth.updateUser.mockResolvedValue({ error: { message: 'Weak password from server' } });
    await renderScreen();
    await fireEvent.press(screen.getByLabelText('Change password'));
    await fireEvent.changeText(screen.getByLabelText('New password'), 'valid-password-1');
    await fireEvent.changeText(screen.getByLabelText('Confirm new password'), 'valid-password-1');
    await fireEvent.press(screen.getByLabelText('Update password'));
    await waitFor(() => expect(screen.getByText('Weak password from server')).toBeTruthy());
  });

  it('logs out only after confirmation', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await renderScreen();
    await fireEvent.press(screen.getByLabelText('Log out'));
    expect(mockSignOut).not.toHaveBeenCalled();
    await act(async () => {
      await pressAlertButton('Log out');
    });
    expect(mockSignOut).toHaveBeenCalledTimes(1);
    alert.mockRestore();
  });

  it('deletes the account after two confirmations, then signs out', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await renderScreen();
    await fireEvent.press(screen.getByLabelText('Delete account'));
    await act(async () => {
      await pressAlertButton('Continue');
    });
    expect(fns().invoke).not.toHaveBeenCalled();
    await act(async () => {
      await pressAlertButton('Delete my account');
    });
    expect(fns().invoke).toHaveBeenCalledWith(
      'delete-account',
      { method: 'POST' },
    );
    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(mockReset).toHaveBeenCalledTimes(1);
    alert.mockRestore();
  });

  it('does not sign out when deletion fails', async () => {
    (supabase as unknown as { functions: unknown }).functions = {
      invoke: jest.fn().mockResolvedValue({ error: { message: 'boom' } }),
    };
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await renderScreen();
    await fireEvent.press(screen.getByLabelText('Delete account'));
    await act(async () => {
      await pressAlertButton('Continue');
    });
    await act(async () => {
      await pressAlertButton('Delete my account');
    });
    expect(mockSignOut).not.toHaveBeenCalled();
    expect(mockReset).not.toHaveBeenCalled();
    alert.mockRestore();
  });
});

