import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import SignUpScreen from './SignUpScreen';
import { ThemeProvider } from '../context/ThemeContext';

const mockSignUp = jest.fn();
const mockPopTo = jest.fn();
let mockLinkFailed: string | null = null;
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ signUp: mockSignUp, linkError: mockLinkFailed }) }));
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: jest.fn(), popTo: mockPopTo }) }));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

const fill = async (email: string) => {
  await fireEvent.changeText(screen.getByPlaceholderText('Email'), email);
  await fireEvent.changeText(screen.getByPlaceholderText('Password (min 8 characters)'), 'secret-pass');
  await fireEvent.press(screen.getByText('Sign up'));
};

beforeEach(async () => {
  jest.clearAllMocks();
  mockSignUp.mockResolvedValue({ error: null });
  await render(
    <ThemeProvider>
      <SignUpScreen />
    </ThemeProvider>,
  );
});

describe('SignUpScreen email check', () => {
  it('shows a suggestion and skips signUp for a typo domain', async () => {
    await fill('sam@gmial.com');
    expect(screen.getByText(/Did you mean sam@gmail\.com/)).toBeTruthy();
    expect(mockSignUp).not.toHaveBeenCalled();
  });
  it('shows an error and skips signUp for a malformed email', async () => {
    await fill('not-an-email');
    expect(screen.getByText('Please enter a valid email address.')).toBeTruthy();
    expect(mockSignUp).not.toHaveBeenCalled();
  });
  it('calls signUp for a valid email', async () => {
    await fill('sam@gmail.com');
    await waitFor(() => expect(mockSignUp).toHaveBeenCalledTimes(1));
  });
});

describe('SignUpScreen password length', () => {
  const submit = async (password: string) => {
    await fireEvent.changeText(screen.getByPlaceholderText('Email'), 'sam@gmail.com');
    await fireEvent.changeText(screen.getByPlaceholderText('Password (min 8 characters)'), password);
    await fireEvent.press(screen.getByText('Sign up'));
  };

  it('rejects 7 characters and skips signUp', async () => {
    await submit('seven77');
    expect(screen.getByText('Password must be at least 8 characters.')).toBeTruthy();
    expect(mockSignUp).not.toHaveBeenCalled();
  });
  it('accepts 8 characters', async () => {
    await submit('eight888');
    await waitFor(() =>
      expect(mockSignUp).toHaveBeenCalledWith(expect.objectContaining({ password: 'eight888' })),
    );
  });
});

describe('SignUpScreen old errors', () => {
  const message = 'Please enter a valid email address.';

  it.each(['Email', 'Password (min 8 characters)', 'Username', 'First name', 'Last name'])(
    'clears the error when the user types in %s',
    async (field) => {
      await fill('not-an-email');
      expect(screen.getByText(message)).toBeTruthy();
      await fireEvent.changeText(screen.getByPlaceholderText(field), 'typed');
      expect(screen.queryByText(message)).toBeNull();
      expect(screen.getByPlaceholderText(field).props.value).toBe('typed');
    },
  );

  it('clears the error when the user leaves for sign in', async () => {
    await fill('not-an-email');
    expect(screen.getByText(message)).toBeTruthy();
    await fireEvent.press(screen.getByText('Sign in'));
    expect(screen.queryByText(message)).toBeNull();
  });
});

describe('SignUpScreen username check', () => {
  it('rejects a hidden character and skips signUp', async () => {
    await fireEvent.changeText(screen.getByPlaceholderText('Username'), 'sam\u200Bshops');
    await fill('sam@gmail.com');
    expect(screen.getByText('Username cannot contain hidden characters or some emoji.')).toBeTruthy();
    expect(mockSignUp).not.toHaveBeenCalled();
  });
});

describe('SignUpScreen after a link that failed', () => {
  it('returns to Sign in, where the message is', async () => {
    expect(mockPopTo).not.toHaveBeenCalled();
    mockLinkFailed = 'expired';
    await fireEvent.changeText(screen.getByPlaceholderText('Email'), 'sam@mail.org');
    expect(mockPopTo).toHaveBeenCalledWith('SignIn');
    mockLinkFailed = null;
  });
});
