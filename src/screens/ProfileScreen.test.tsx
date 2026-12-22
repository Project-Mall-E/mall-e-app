import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import ProfileScreen from './ProfileScreen';
import { Providers, scrollViewsAbove } from '../testUtils';

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
  useFocusEffect: () => {},
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('../context/AuthContext', () => ({
  ...jest.requireActual('../context/AuthContext'),
  useAuth: () => ({
    user: { id: 'u1', email: 'shopper@example.test' },
    profile: { username: 'sam_shops', first_name: 'Sam', last_name: 'Lee', avatar_url: null },
    refreshProfile: jest.fn(),
  }),
}));
jest.mock('../navigation/ScreenHeader', () => () => null);
jest.mock('../components/ProfileStoresSection', () => () => null);
jest.mock('react-native-toast-message', () => ({ __esModule: true, default: { show: jest.fn() } }));
jest.mock('expo-image-picker', () => ({}));

describe('ProfileScreen', () => {
  it('lets the buttons of the new list dialog take the first press with the keyboard open', async () => {
    await render(<ProfileScreen />, { wrapper: Providers });
    await act(async () => {});
    await fireEvent.press(screen.getByRole('button', { name: 'Create New List' }));

    const scrollViews = scrollViewsAbove(screen.getByPlaceholderText('List name'));
    // The dialog body and the tab pager.
    expect(scrollViews.length).toBeGreaterThanOrEqual(2);
    for (const view of scrollViews) expect(view.props.keyboardShouldPersistTaps).toBe('handled');
  });
});
