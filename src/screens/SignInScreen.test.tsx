import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import SignInScreen from './SignInScreen';
import { ThemeProvider } from '../context/ThemeContext';

const mockSignIn = jest.fn();
const mockNavigate = jest.fn();
const mockSendLink = jest.fn();
const mockClearLinkError = jest.fn();
let mockLinkFailed = false;
jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    signIn: mockSignIn,
    sendMagicLink: mockSendLink,
    linkFailed: mockLinkFailed,
    clearLinkError: mockClearLinkError,
  }),
}));
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: mockNavigate }) }));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

beforeEach(async () => {
  jest.clearAllMocks();
  mockSignIn.mockResolvedValue({ error: null });
  mockSendLink.mockResolvedValue({ error: null });
  mockLinkFailed = false;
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
  it('explains it, keeps password sign-in, and clears on typing', async () => {
    mockLinkFailed = true;
    // Typing renders the screen again, which picks up the failed link.
    await fireEvent.changeText(screen.getByPlaceholderText('Email'), 'sam@mail.org');
    await fireEvent.press(screen.getByLabelText('Show password'));
    expect(screen.getByText(/That email link did not sign you in/)).toBeTruthy();
    expect(screen.getByPlaceholderText('Password')).toBeTruthy();
    mockClearLinkError.mockClear();
    await fireEvent.changeText(screen.getByPlaceholderText('Password'), 'x');
    expect(mockClearLinkError).toHaveBeenCalled();
  });
});
