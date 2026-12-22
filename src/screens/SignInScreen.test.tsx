import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import SignInScreen from './SignInScreen';
import { ThemeProvider } from '../context/ThemeContext';

const mockSignIn = jest.fn();
const mockNavigate = jest.fn();
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ signIn: mockSignIn }) }));
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: mockNavigate }) }));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

beforeEach(async () => {
  jest.clearAllMocks();
  mockSignIn.mockResolvedValue({ error: null });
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
});
