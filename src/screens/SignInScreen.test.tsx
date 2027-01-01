import React from 'react';
import { BackHandler } from 'react-native';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react-native';
import SignInScreen from './SignInScreen';
import { ThemeProvider } from '../context/ThemeContext';

const mockSignIn = jest.fn();
const mockNavigate = jest.fn();
const mockSendLink = jest.fn();
const mockClearLinkError = jest.fn();
const mockResend = jest.fn();
const mockReset = jest.fn();
let mockResetAsked = false;
let mockLinkError: string | null = null;
jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    signIn: mockSignIn,
    sendMagicLink: mockSendLink,
    resendConfirmation: mockResend,
    requestPasswordReset: mockReset,
    resetAsked: mockResetAsked,
    linkError: mockLinkError,
    clearLinkError: mockClearLinkError,
  }),
}));
let mockFocused = true;
jest.mock('@react-navigation/native', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    useNavigation: () => ({ navigate: mockNavigate }),
    useFocusEffect: (effect: () => void | (() => void)) =>
      useEffect(() => (mockFocused ? effect() : undefined), [effect]),
  };
});
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

beforeEach(async () => {
  jest.clearAllMocks();
  mockSignIn.mockResolvedValue({ error: null });
  mockSendLink.mockResolvedValue({ error: null });
  mockResend.mockResolvedValue({ error: null });
  mockReset.mockResolvedValue({ error: null });
  mockLinkError = null;
  mockResetAsked = false;
  mockFocused = true;
  await render(
    <ThemeProvider>
      <SignInScreen />
    </ThemeProvider>,
  );
});

describe('SignInScreen', () => {
  it('shows the logo and the welcome line', () => {
    expect(screen.getByLabelText('Mall-E')).toBeTruthy();
    expect(screen.getByText('Welcome back')).toBeTruthy();
  });

  it('asks for the email, then the password, then a long enough password', async () => {
    await fireEvent.press(screen.getByText('Sign in'));
    expect(screen.getByText('Please enter your email.')).toBeTruthy();
    await fireEvent.changeText(screen.getByPlaceholderText('Email'), 'sam@example.com');
    await fireEvent.press(screen.getByText('Sign in'));
    expect(screen.getByText('Please enter your password.')).toBeTruthy();
    await fireEvent.changeText(screen.getByPlaceholderText('Password'), 'abc');
    await fireEvent.press(screen.getByText('Sign in'));
    expect(screen.getByText('Password must be at least 6 characters.')).toBeTruthy();
    expect(mockSignIn).not.toHaveBeenCalled();
  });

  it('still signs in with an older 6-character password', async () => {
    await fireEvent.changeText(screen.getByPlaceholderText('Email'), 'sam@example.com');
    await fireEvent.changeText(screen.getByPlaceholderText('Password'), 'old666');
    await fireEvent.press(screen.getByText('Sign in'));
    await waitFor(() => expect(mockSignIn).toHaveBeenCalledTimes(1));
  });

  it('shows the error box when sign in fails', async () => {
    mockSignIn.mockResolvedValue({ error: { message: 'Invalid login credentials' } });
    await fireEvent.changeText(screen.getByPlaceholderText('Email'), 'sam@example.com');
    await fireEvent.changeText(screen.getByPlaceholderText('Password'), 'secret-pass');
    await fireEvent.press(screen.getByText('Sign in'));
    await waitFor(() => expect(screen.getByText('Invalid login credentials')).toBeTruthy());
  });

  it('disables the button and the fields while loading', async () => {
    let resolve: (v: { error: null }) => void = () => {};
    mockSignIn.mockReturnValue(new Promise((r) => (resolve = r)));
    await fireEvent.changeText(screen.getByPlaceholderText('Email'), 'sam@example.com');
    await fireEvent.changeText(screen.getByPlaceholderText('Password'), 'secret-pass');
    // Not awaited: the press handler stays pending until `resolve` runs.
    void fireEvent.press(screen.getByText('Sign in'));
    await waitFor(() => expect(screen.queryByText('Sign in')).toBeNull());
    expect(screen.getByPlaceholderText('Email').props.editable).toBe(false);
    resolve({ error: null });
    await waitFor(() => expect(screen.getByText('Sign in')).toBeTruthy());
  });

  it('toggles password visibility', async () => {
    expect(screen.getByPlaceholderText('Password').props.secureTextEntry).toBe(true);
    await fireEvent.press(screen.getByLabelText('Show password'));
    expect(screen.getByPlaceholderText('Password').props.secureTextEntry).toBe(false);
    expect(screen.getByLabelText('Hide password')).toBeTruthy();
  });

  it.each(['Email', 'Password'])('clears the error when the user types in %s', async (field) => {
    await fireEvent.press(screen.getByText('Sign in'));
    expect(screen.getByText('Please enter your email.')).toBeTruthy();
    await fireEvent.changeText(screen.getByPlaceholderText(field), 'typed');
    expect(screen.queryByText('Please enter your email.')).toBeNull();
    expect(screen.getByPlaceholderText(field).props.value).toBe('typed');
  });

  it('clears the error when the user leaves for sign up', async () => {
    await fireEvent.press(screen.getByText('Sign in'));
    expect(screen.getByText('Please enter your email.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Sign up'));
    expect(screen.queryByText('Please enter your email.')).toBeNull();
  });

  it('goes to sign up', async () => {
    await fireEvent.press(screen.getByText('Sign up'));
    expect(mockNavigate).toHaveBeenCalledWith('SignUp');
  });

  const askForLink = async (email: string) => {
    await fireEvent.changeText(screen.getByPlaceholderText('Email'), email);
    await fireEvent.press(screen.getByText('Email me a sign-in link'));
  };

  it('emails a link without a password, says so, and goes back', async () => {
    await askForLink('  sam@mail.org ');
    expect(mockSendLink).toHaveBeenCalledWith('sam@mail.org');
    expect(screen.getByText('Check your email')).toBeTruthy();
    expect(screen.getByText(/sam@mail\.org.*Open the link on this phone/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Back to Sign in'));
    expect(screen.getByPlaceholderText('Password')).toBeTruthy();
  });

  it('checks the email before it asks for a link', async () => {
    await askForLink('sam');
    expect(screen.getByText('Please enter a valid email address.')).toBeTruthy();
    expect(mockSendLink).not.toHaveBeenCalled();
  });

  it('shows why a link could not be sent', async () => {
    mockSendLink.mockResolvedValue({ error: new Error('Could not send the link.') });
    await askForLink('sam@mail.org');
    expect(screen.getByText('Could not send the link.')).toBeTruthy();
    expect(screen.queryByText('Check your email')).toBeNull();
  });

  it('blocks a second request while the link is sending', async () => {
    let resolve: (v: { error: null }) => void = () => {};
    mockSendLink.mockReturnValue(new Promise((r) => (resolve = r)));
    await fireEvent.changeText(screen.getByPlaceholderText('Email'), 'sam@mail.org');
    void fireEvent.press(screen.getByText('Email me a sign-in link'));
    await waitFor(() => expect(screen.getByText('Sending link…')).toBeTruthy());
    await fireEvent.press(screen.getByText('Sending link…'));
    await fireEvent.press(screen.getByText('Sign in'));
    expect(mockSendLink).toHaveBeenCalledTimes(1);
    expect(mockSignIn).not.toHaveBeenCalled();
    resolve({ error: null });
    await waitFor(() => expect(screen.getByText('Check your email')).toBeTruthy());
  });
});

describe('SignInScreen after a link that failed', () => {
  // Typing renders the screen again, which picks up the failed link.
  const failLink = async (reason: string) => {
    mockLinkError = reason;
    await fireEvent.changeText(screen.getByPlaceholderText('Email'), 'sam@mail.org');
  };
  const send = () => fireEvent.press(screen.getByText('Send new confirmation email'));

  it.each([
    ['expired', /has expired or was already used/],
    ['other_phone', /may have been asked for on another phone/],
    ['offline', /could not reach the server/],
    ['invalid', /link is not valid/],
  ])('explains a %s link and offers a new email or the password', async (reason, message) => {
    await failLink(reason);
    expect(screen.getByText(message)).toBeTruthy();
    expect(screen.getByText('Send new confirmation email')).toBeTruthy();
    await fireEvent.press(screen.getByText('Sign in with password'));
    expect(mockClearLinkError).toHaveBeenCalled();
  });

  it('keeps the message while the user types the address', async () => {
    await failLink('expired');
    await fireEvent.changeText(screen.getByPlaceholderText('Email'), 'kim@mail.org');
    expect(screen.getByText('That link did not work')).toBeTruthy();
    expect(mockClearLinkError).not.toHaveBeenCalled();
  });

  it('sends to the typed address and does not say whether it has an account', async () => {
    await failLink('expired');
    mockClearLinkError.mockImplementationOnce(() => {
      mockLinkError = null;
    });
    await send();
    expect(mockResend).toHaveBeenCalledWith('sam@mail.org');
    expect(screen.getByText(/^If sam@mail\.org is waiting to be confirmed/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Back to Sign in'));
    expect(screen.getByPlaceholderText('Password')).toBeTruthy();
  });

  it('shows a refused request and never says an email was sent', async () => {
    mockResend.mockResolvedValue({ error: new Error('Please wait a minute. No new email was sent.') });
    await failLink('expired');
    await send();
    expect(screen.getByText('Please wait a minute. No new email was sent.')).toBeTruthy();
    expect(screen.queryByText('Check your email')).toBeNull();
  });

  it('checks the address before it sends', async () => {
    await failLink('expired');
    await fireEvent.changeText(screen.getByPlaceholderText('Email'), 'sam');
    await send();
    expect(screen.getByText('Please enter a valid email address.')).toBeTruthy();
    expect(mockResend).not.toHaveBeenCalled();
  });

  it('drops the error of an earlier sign-in try', async () => {
    await fireEvent.press(screen.getByText('Sign in'));
    await failLink('invalid');
    mockLinkError = 'expired';
    await fireEvent.changeText(screen.getByPlaceholderText('Email'), 'kim@mail.org');
    expect(screen.queryByText('Please enter your email.')).toBeNull();
  });
});

describe('SignInScreen Android Back', () => {
  const handlers: Parameters<typeof BackHandler.addEventListener>[1][] = [];
  beforeEach(() => {
    handlers.length = 0;
    jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_event, handler) => {
      handlers.push(handler);
      return { remove: () => void handlers.splice(handlers.indexOf(handler), 1) };
    });
  });
  afterEach(() => jest.restoreAllMocks());

  /** Presses Back and says whether the screen took it. False means Android leaves the app. */
  const back = async () => {
    let taken = false;
    await act(async () => {
      taken = handlers[handlers.length - 1]?.({ type: 'hardwareBackPress', timeStamp: 0 }) === true;
    });
    return taken;
  };
  const typeEmail = () => fireEvent.changeText(screen.getByPlaceholderText('Email'), 'sam@mail.org');
  const expectForm = () => {
    expect(screen.getByText('Welcome back')).toBeTruthy();
    expect(screen.getByPlaceholderText('Password')).toBeTruthy();
  };
  const failLink = async () => {
    mockLinkError = 'expired';
    mockClearLinkError.mockImplementation(() => {
      mockLinkError = null;
    });
    await typeEmail();
  };
  afterEach(() => mockClearLinkError.mockReset());

  it('leaves the app from the Sign in form', async () => {
    expect(await back()).toBe(false);
  });

  it('returns from the password reset view and drops its error', async () => {
    await fireEvent.press(screen.getByText('Forgot password?'));
    await fireEvent.press(screen.getByText('Send reset link'));
    expect(screen.getByText('Please enter your email.')).toBeTruthy();
    expect(await back()).toBe(true);
    expectForm();
    expect(screen.queryByText('Please enter your email.')).toBeNull();
    expect(await back()).toBe(false);
  });

  it.each([
    ['a sent reset email', ['Forgot password?', 'Send reset link']],
    ['a sent sign-in link', ['Email me a sign-in link']],
  ])('returns from the message about %s', async (_name, presses) => {
    await typeEmail();
    for (const label of presses) await fireEvent.press(screen.getByText(label));
    expect(screen.getByText('Check your email')).toBeTruthy();
    expect(await back()).toBe(true);
    expectForm();
  });

  it('returns from the message about a sent confirmation email', async () => {
    await failLink();
    await fireEvent.press(screen.getByText('Send new confirmation email'));
    expect(screen.getByText(/waiting to be confirmed/)).toBeTruthy();
    expect(await back()).toBe(true);
    expectForm();
  });

  it.each([false, true])('returns from a link that did not work (reset asked: %s)', async (asked) => {
    mockResetAsked = asked;
    await failLink();
    expect(screen.getByText('That link did not work')).toBeTruthy();
    expect(await back()).toBe(true);
    // The real context renders the screen again after it clears the link.
    await fireEvent.changeText(screen.getByPlaceholderText('Email'), 'kim@mail.org');
    expectForm();
  });

  it('stays on the view while the email is sending', async () => {
    let resolve: (v: { error: null }) => void = () => {};
    mockReset.mockReturnValue(new Promise((r) => (resolve = r)));
    await typeEmail();
    await fireEvent.press(screen.getByText('Forgot password?'));
    void fireEvent.press(screen.getByText('Send reset link'));
    await waitFor(() => expect(screen.queryByText('Send reset link')).toBeNull());
    expect(await back()).toBe(true);
    expect(screen.getByText('Reset your password')).toBeTruthy();
    await act(async () => resolve({ error: null }));
    expect(screen.getByText('Check your email')).toBeTruthy();
  });

  it('does not take Back while Sign up is on top', async () => {
    mockFocused = false;
    await fireEvent.press(screen.getByText('Forgot password?'));
    expect(await back()).toBe(false);
  });
});
