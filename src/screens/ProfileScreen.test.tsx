import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import ProfileScreen from './ProfileScreen';
import { Providers, scrollViewsAbove } from '../testUtils';

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
  useFocusEffect: () => {},
  useIsFocused: () => true,
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
let mockUsername: string | null = 'sam_shops';
jest.mock('../context/AuthContext', () => ({
  ...jest.requireActual('../context/AuthContext'),
  useAuth: () => ({
    user: { id: 'u1', email: 'shopper@example.test' },
    profile: { username: mockUsername, first_name: 'Sam', last_name: 'Lee', avatar_url: null },
    refreshProfile: jest.fn(),
  }),
}));
jest.mock('../navigation/ScreenHeader', () => () => null);
jest.mock('../components/ProfileStoresSection', () => () => null);
jest.mock('react-native-toast-message', () => ({ __esModule: true, default: { show: jest.fn() } }));
jest.mock('expo-image-picker', () => ({
  requestMediaLibraryPermissionsAsync: jest.fn(async () => ({ granted: true })),
  launchImageLibraryAsync: jest.fn(async () => ({ canceled: true })),
}));

describe('ProfileScreen', () => {
  afterEach(() => {
    mockUsername = 'sam_shops';
  });

  it('asks a user without a username to add one to the profile, and promises no other feature', async () => {
    mockUsername = null;
    await render(<ProfileScreen />, { wrapper: Providers });
    await act(async () => {});

    expect(screen.getByText('Add a username to show on your profile')).toBeTruthy();
    expect(screen.queryByText(/friends/i)).toBeNull();
  });

  it('lets the buttons of the new list dialog take the first press with the keyboard open', async () => {
    await render(<ProfileScreen />, { wrapper: Providers });
    await act(async () => {});
    await fireEvent.press(screen.getByRole('button', { name: 'Create New List' }));

    const scrollViews = scrollViewsAbove(screen.getByPlaceholderText('List name'));
    // The dialog body and the tab pager.
    expect(scrollViews.length).toBeGreaterThanOrEqual(2);
    for (const view of scrollViews) expect(view.props.keyboardShouldPersistTaps).toBe('handled');
  });

  // Android's system picker needs no permission, and the app declares no storage one,
  // so asking there would be denied on Android 12 and earlier.
  it.each([
    ['android', 0],
    ['ios', 1],
  ] as const)('opens the photo picker on %s after %i permission requests', async (os, requests) => {
    jest.clearAllMocks();
    jest.replaceProperty(Platform, 'OS', os);
    await render(<ProfileScreen />, { wrapper: Providers });
    await act(async () => {});
    await fireEvent.press(screen.getByLabelText('Change profile photo'));

    expect(ImagePicker.requestMediaLibraryPermissionsAsync).toHaveBeenCalledTimes(requests);
    expect(ImagePicker.launchImageLibraryAsync).toHaveBeenCalledTimes(1);
    jest.restoreAllMocks();
  });
});
