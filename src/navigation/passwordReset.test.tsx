// The whole password reset, from Sign in to the app, against a stand-in for Supabase.
import React, { useEffect } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import RootNavigator from './RootNavigator';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { ThemeProvider } from '../context/ThemeContext';
import { supabase } from '../lib/supabase';

// The real module encrypts with native code. The stand-in keeps what the client and the app save.
jest.mock('../lib/sessionStorage', () => {
  const items = new Map<string, string>();
  const written = new Map<string, string>();
  // SecureStore refuses other names on a phone.
  const check = (name: string) => {
    if (!/^[\w.-]+$/.test(name)) throw new Error(`Invalid key: ${name}`);
  };
  return {
    items,
    lastWrittenVerifier: (name: string) => written.get(name) ?? null,
    sessionStorage: {
      getItem: async (name: string) => items.get(name) ?? null,
      setItem: async (name: string, value: string) => {
        check(name);
        if (name.endsWith('-code-verifier')) written.set(name, value);
        items.set(name, value);
      },
      removeItem: async (name: string) => {
        check(name);
        items.delete(name);
      },
    },
  };
});
const { items, sessionStorage } = jest.requireMock('../lib/sessionStorage');

jest.mock('../context/UserContext', () => ({
  useUserSelector: (select: (values: unknown) => unknown) => select({ accountDataStatus: 'ready' }),
  useUserActions: () => ({ retryAccountData: jest.fn() }),
}));
// The signed-out app opens Sign in on top of itself, so here it is Sign in at once.
jest.mock('./AppNavigator', () => {
  const { Text } = jest.requireActual('react-native');
  const SignIn = jest.requireActual('../screens/SignInScreen').default;
  const { useAuth: useMockedAuth } = jest.requireActual('../context/AuthContext');
  const App = () => (useMockedAuth().session ? <Text>THE APP</Text> : <SignIn />);
  return { __esModule: true, default: App };
});
jest.mock('./OnboardingNavigator', () => ({ __esModule: true, default: () => null }));
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
  useFocusEffect: jest.requireActual('react').useEffect,
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

const EMAIL = 'sam@mail.org';
const CALLBACK = 'com.celestialdragonfly.malle://auth/callback';
const VERIFIER_KEY = 'test-token-code-verifier';
const session = { access_token: 'token', user: { id: 'u1', email: EMAIL } } as Session;

let listener: (event: AuthChangeEvent, s: Session | null) => void;
let saved: Session | null;
/** The secret the server checks the link against: that of the latest request, refused or not. */
let challenge: string | null;
let requests: number;
let refuse: { status: number; code?: string; name?: string } | null;

function emit(event: AuthChangeEvent, s: Session | null) {
  saved = s;
  listener(event, s);
}

const auth = {
  storageKey: 'test-token',
  onAuthStateChange: jest.fn((callback) => {
    listener = callback;
    void Promise.resolve().then(() => callback('INITIAL_SESSION', saved));
    return { data: { subscription: { unsubscribe: jest.fn() } } };
  }),
  resetPasswordForEmail: jest.fn(async () => {
    const verifier = `secret-${++requests}/recovery`;
    await sessionStorage.setItem(VERIFIER_KEY, verifier);
    // A request that never reaches the server does not change what it expects.
    if (refuse?.name !== 'AuthRetryableFetchError') challenge = verifier;
    if (!refuse) return { error: null };
    await sessionStorage.removeItem(VERIFIER_KEY);
    return { error: refuse };
  }),
  exchangeCodeForSession: jest.fn(async () => {
    const verifier = await sessionStorage.getItem(VERIFIER_KEY);
    if (!verifier) return { error: { name: 'AuthPKCECodeVerifierMissingError' } };
    await sessionStorage.removeItem(VERIFIER_KEY);
    if (verifier !== challenge) return { error: { code: 'bad_code_verifier' } };
    emit('PASSWORD_RECOVERY', session);
    return { error: null };
  }),
  updateUser: jest.fn(),
  signOut: jest.fn(async ({ scope }: { scope: string }) => {
    if (scope !== 'others') emit('SIGNED_OUT', null);
    return { error: null };
  }),
  signInWithPassword: jest.fn(async () => {
    emit('SIGNED_IN', session);
    return { error: null };
  }),
};

beforeEach(async () => {
  jest.clearAllMocks();
  jest.restoreAllMocks();
  await AsyncStorage.clear();
  items.clear();
  saved = null;
  challenge = null;
  requests = 0;
  refuse = null;
  auth.updateUser.mockImplementation(async () => ({ error: null }));
  Object.assign(supabase.auth, auth);
  (supabase.from as jest.Mock).mockImplementation(() => ({
    select: () => ({ eq: () => ({ single: async () => ({ data: { id: 'u1', onboarded_at: 'x' }, error: null }) }) }),
  }));
});

const links: { open?: (url: string) => Promise<void> } = {};
function Links() {
  const { openAuthLink } = useAuth();
  useEffect(() => {
    links.open = openAuthLink;
  }, [openAuthLink]);
  return null;
}

/** A fresh start of the app. */
const startApp = () =>
  render(
    <ThemeProvider>
      <AuthProvider>
        <Links />
        <RootNavigator />
      </AuthProvider>
    </ThemeProvider>,
  );

const press = (text: string) => fireEvent.press(screen.getByText(text));
const type = (placeholder: string, value: string) =>
  fireEvent.changeText(screen.getByPlaceholderText(placeholder), value);
const tapLink = (url = `${CALLBACK}?code=c1`) => act(() => links.open!(url));

async function askForLink(email = EMAIL) {
  await press('Forgot password?');
  await type('Email', email);
  await press('Send reset link');
}

async function choosePassword(password: string, confirm = password) {
  await type('New password', password);
  await type('Confirm new password', confirm);
  await press('Save new password');
}

describe('password reset', () => {
  it('goes from Sign in to a new password to the app', async () => {
    await startApp();
    await waitFor(() => screen.getByText('Forgot password?'));
    await askForLink();
    expect(screen.getByText(`If there is an account for ${EMAIL}, we sent it a password reset link. Open the link on this phone.`)).toBeTruthy();
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith(EMAIL, { redirectTo: CALLBACK });

    await tapLink();
    expect(screen.getByText('Choose a new password')).toBeTruthy();
    expect(screen.queryByText('THE APP')).toBeNull();

    await choosePassword('short');
    expect(screen.getByText('Password must be at least 8 characters.')).toBeTruthy();
    await choosePassword('long-enough-1', 'long-enough-2');
    expect(screen.getByText('The two passwords do not match.')).toBeTruthy();
    expect(auth.updateUser).not.toHaveBeenCalled();

    await choosePassword('long-enough-1');
    await waitFor(() => screen.getByText('THE APP'));
    // No current password: the user does not know it.
    expect(auth.updateUser).toHaveBeenCalledWith({ password: 'long-enough-1' });
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'others' });
  });

  it.each([
    ['the same password', { code: 'same_password', message: 'x' }, 'Choose a password that is different from your old one.'],
    ['a weak password', { code: 'weak_password', message: 'Too easy.' }, 'Too easy.'],
    ['an old reset', { code: 'reauthentication_needed', message: 'x' }, 'This reset took too long. Sign out and ask for a new link.'],
    ['no network', { name: 'AuthRetryableFetchError', message: 'x' }, 'Could not save your password. Check your connection and try again.'],
  ])('stays on the new password screen after %s', async (_name, error, message) => {
    auth.updateUser.mockResolvedValue({ error });
    await startApp();
    await waitFor(() => screen.getByText('Forgot password?'));
    await askForLink();
    await tapLink();
    await choosePassword('long-enough-1');
    await waitFor(() => screen.getByText(message));
    expect(screen.queryByText('THE APP')).toBeNull();
    expect(auth.signOut).not.toHaveBeenCalled();
  });

  it('asks again after a restart, until the password is saved', async () => {
    const first = await startApp();
    await waitFor(() => screen.getByText('Forgot password?'));
    await askForLink();
    await tapLink();
    await first.unmount();

    const second = await startApp();
    await waitFor(() => screen.getByText('Choose a new password'));
    expect(screen.queryByText('THE APP')).toBeNull();
    await choosePassword('long-enough-1');
    await waitFor(() => screen.getByText('THE APP'));
    await second.unmount();

    await startApp();
    await waitFor(() => screen.getByText('THE APP'));
  });

  it('signs out this phone only, and a later sign-in asks nothing', async () => {
    await startApp();
    await waitFor(() => screen.getByText('Forgot password?'));
    await askForLink();
    await tapLink();
    await press('Sign out');
    await waitFor(() => screen.getByText('Forgot password?'));
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' });

    await type('Email', EMAIL);
    await type('Password', 'old-password');
    await press('Sign in');
    await waitFor(() => screen.getByText('THE APP'));
  });

  it('refuses a second email that is asked for at once, and the first link works', async () => {
    await startApp();
    await waitFor(() => screen.getByText('Forgot password?'));
    await askForLink();
    await press('Back to Sign in');
    await askForLink('Sam@mail.org');
    expect(screen.getByText('Please wait a minute before you ask for another email. No new email was sent.')).toBeTruthy();
    expect(screen.queryByText('Check your email')).toBeNull();
    expect(auth.resetPasswordForEmail).toHaveBeenCalledTimes(1);
    await tapLink();
    expect(screen.getByText('Choose a new password')).toBeTruthy();
  });

  it.each([
    ['too soon', { status: 429, code: 'over_email_send_rate_limit' }, 'Please wait a minute before you ask for another email. No new email was sent.'],
    ['offline', { status: 0, name: 'AuthRetryableFetchError' }, 'No email was sent. Check your connection and try again.'],
    ['failed', { status: 500 }, 'No email was sent. Try again later.'],
  ])('keeps the first link working when a later request is %s, also after a restart', async (_name, error, message) => {
    const first = await startApp();
    await waitFor(() => screen.getByText('Forgot password?'));
    await askForLink();
    await first.unmount();

    await startApp();
    await waitFor(() => screen.getByText('Forgot password?'));
    refuse = error;
    await askForLink();
    expect(screen.getByText(message)).toBeTruthy();
    expect(screen.queryByText('Check your email')).toBeNull();
    // Twice, so the older secret is not lost either.
    await press('Send reset link');
    await tapLink();
    expect(screen.getByText('Choose a new password')).toBeTruthy();
  });

  it.each([
    ['expired or used', `${CALLBACK}?error=access_denied&error_code=otp_expired`, /expired or was already used/],
    ['opened on another phone', `${CALLBACK}?code=c1`, /asked for on another phone/],
  ])('offers a new link for a link that is %s, on the phone that asked', async (_name, url, reason) => {
    await startApp();
    await waitFor(() => screen.getByText('Forgot password?'));
    await askForLink();
    items.clear();
    jest.spyOn(Date, 'now').mockReturnValue(Date.now() + 61_000);
    await tapLink(url);
    expect(screen.getByText(reason)).toBeTruthy();
    await press('Send new reset link');
    await waitFor(() => screen.getByText('Check your email'));
    expect(auth.resetPasswordForEmail).toHaveBeenCalledTimes(2);
  });

  it('says the email was sent when the phone cannot save its own notes', async () => {
    await startApp();
    await waitFor(() => screen.getByText('Forgot password?'));
    jest.spyOn(sessionStorage, 'removeItem').mockImplementation(async (name) => {
      if (name !== VERIFIER_KEY) throw new Error('storage');
    });
    await askForLink();
    expect(screen.getByText('Check your email')).toBeTruthy();
  });

  it('offers a reset on a phone that did not ask for one', async () => {
    await startApp();
    await waitFor(() => screen.getByText('Forgot password?'));
    await tapLink();
    expect(screen.getByText('That link did not work')).toBeTruthy();
    await fireEvent.press(screen.getByText('Get a new link'));
    expect(screen.getByText('Reset your password')).toBeTruthy();
    await type('Email', EMAIL);
    await press('Send reset link');
    await waitFor(() => screen.getByText('Check your email'));
  });
});
