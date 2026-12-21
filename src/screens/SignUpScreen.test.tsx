import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import SignUpScreen from './SignUpScreen';
import { ThemeProvider } from '../context/ThemeContext';

const mockSignUp = jest.fn();
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ signUp: mockSignUp }) }));
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: jest.fn() }) }));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

const fill = async (email: string) => {
  await fireEvent.changeText(screen.getByPlaceholderText('Email'), email);
  await fireEvent.changeText(screen.getByPlaceholderText('Password (min 6 characters)'), 'secret-pass');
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
