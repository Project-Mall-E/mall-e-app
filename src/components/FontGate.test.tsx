import React from 'react';
import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { useFonts } from 'expo-font';
import App from '../../App';
import { supabase } from '../lib/supabase';

jest.mock('expo-font', () => ({
  ...jest.requireActual('expo-font'),
  useFonts: jest.fn(),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

const fonts = useFonts as jest.Mock;

beforeEach(() => {
  (supabase.auth.getSession as jest.Mock).mockResolvedValue({ data: { session: null } });
  (supabase.auth.onAuthStateChange as jest.Mock).mockReturnValue({
    data: { subscription: { unsubscribe: jest.fn() } },
  });
});

const styleOf = (text: string | RegExp) => {
  return StyleSheet.flatten(screen.getByText(text).props.style);
};

describe('app typeface', () => {
  it('shows only the loading mark while the font loads', async () => {
    fonts.mockReturnValue([false, null]);
    await render(<App />);
    expect(screen.getByLabelText('Loading Mall-E')).toBeTruthy();
    expect(screen.queryByText('Welcome back')).toBeNull();
  });

  it('uses Instrument Sans once the font is ready', async () => {
    fonts.mockReturnValue([true, null]);
    await render(<App />);
    await screen.findByText('Welcome back');
    expect(styleOf(/Don't have an account/).fontFamily).toBe('InstrumentSans_500Medium');
    expect(styleOf('Sign in').fontFamily).toBe('InstrumentSans_600SemiBold');
  });

  it('starts with the system font when the font fails to load', async () => {
    fonts.mockReturnValue([false, new Error('no font')]);
    await render(<App />);
    await screen.findByText('Welcome back');
    expect(styleOf('Welcome back').fontFamily).toBeUndefined();
    expect(styleOf('Sign in').fontWeight).toBe('600');
  });
});
