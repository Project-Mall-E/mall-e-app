import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import SizePrompt from './SizePrompt';
import { ThemeProvider } from '../context/ThemeContext';
import { sizePromptKey } from '../lib/sizePromptKey';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: mockNavigate }) }));
let mockProfile: { created_at: string; size_preferences: unknown };
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { id: 'u1' }, profile: mockProfile }) }));

const mount = async () => {
  await render(<SizePrompt />, { wrapper: ThemeProvider });
  await act(async () => {});
};
const message = () => screen.queryByLabelText('Add your sizes in Settings');

beforeEach(async () => {
  await AsyncStorage.clear();
  mockNavigate.mockReset();
  mockProfile = { created_at: '2026-12-01T10:00:00Z', size_preferences: null };
});

describe('SizePrompt', () => {
  it('points an older account with no size to Settings', async () => {
    await mount();
    fireEvent.press(message()!);
    expect(mockNavigate).toHaveBeenCalledWith('Settings');
  });

  it('stays closed once closed', async () => {
    await mount();
    await act(async () => {
      fireEvent.press(screen.getByLabelText('Close size message'));
    });
    expect(message()).toBeNull();
    expect(await AsyncStorage.getItem(sizePromptKey('u1'))).toBe('1');
    await screen.unmount();
    await mount();
    expect(message()).toBeNull();
  });

  it('does not show to a new account', async () => {
    mockProfile = { created_at: '2026-12-29T09:00:00Z', size_preferences: null };
    await mount();
    expect(message()).toBeNull();
  });

  it('does not show when sizes are saved', async () => {
    mockProfile = { created_at: '2026-12-01T10:00:00Z', size_preferences: { mens: { tops: ['letter:M'] } } };
    await mount();
    expect(message()).toBeNull();
  });
});
