import React from 'react';
import { render, screen, fireEvent, act, userEvent } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import AppNavigator from './AppNavigator';
import { resetNewStores } from '../hooks/useNewStores';
import { seenStoresKey } from '../lib/seenStoresKey';
import { Providers, TEST_USER_ID } from '../testUtils';

const mockStores = ['Nike', 'Zara'];
jest.mock('../hooks/useStores', () => ({ useStores: () => ({ stores: mockStores }) }));

jest.mock('../screens/HomeScreen', () => () => null);
jest.mock('../screens/ExploreScreen', () => () => null);
jest.mock('../screens/SearchScreen', () => () => null);
jest.mock('../screens/ProductDetailScreen', () => () => null);
jest.mock('../screens/SettingsScreen', () => () => null);
jest.mock('../screens/StoresScreen', () => () => null);
jest.mock('../components/ProfileSavedSection', () => () => null);
jest.mock('../components/ProfileStoresSection', () => () => null);
jest.mock('./ScreenHeader', () => () => null);
jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    session: {},
    user: { id: 'test-user' },
    profile: null,
    profileStatus: 'ready',
    refreshProfile: jest.fn(),
  }),
}));

const seeded = { badge: ['Nike'], label: ['Nike'] };

async function openProfile() {
  await render(
    <NavigationContainer>
      <AppNavigator />
    </NavigationContainer>,
    { wrapper: Providers }
  );
  await act(async () => {});
  await userEvent.press(screen.getByRole('button', { name: /^Profile/ }));
  await act(async () => {});
}

const record = async () => JSON.parse((await AsyncStorage.getItem(seenStoresKey(TEST_USER_ID))) ?? 'null');

const expectBadges = (shown: boolean) => {
  const count = shown ? 1 : 0;
  expect(screen.queryAllByTestId('profile-tab-icon-badge').length > 0).toBe(shown);
  expect(screen.queryAllByTestId('profile-tab-badge-stores')).toHaveLength(count);
  expect(screen.queryAllByLabelText('Profile, new stores')).toHaveLength(count);
  expect(screen.queryAllByRole('tab', { name: 'Stores, new stores' })).toHaveLength(count);
};

beforeEach(async () => {
  resetNewStores();
  await AsyncStorage.clear();
  await AsyncStorage.setItem(seenStoresKey(TEST_USER_ID), JSON.stringify(seeded));
});

describe('new store badges', () => {
  it('stay on the Lists and Favorites tabs, and go away on a tap on Stores', async () => {
    await openProfile();
    expectBadges(true);
    await fireEvent.press(screen.getByRole('tab', { name: 'Favorites' }));
    expectBadges(true);
    await fireEvent.press(screen.getByRole('tab', { name: 'Stores, new stores' }));
    expectBadges(false);
    // The label on the all-stores screen is still due.
    expect(await record()).toEqual({ badge: ['Nike', 'Zara'], label: ['Nike'] });
  });

  // Android keeps a label that is only removed, so each one has to be replaced.
  it('replace the screen reader labels on Android', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    await openProfile();
    await fireEvent.press(screen.getByRole('tab', { name: 'Stores, new stores' }));
    expect(screen.getByRole('tab', { name: 'Stores' }).props.accessibilityLabel).toBe('Stores');
    expect(screen.getAllByLabelText('Profile')).toHaveLength(1);
    jest.restoreAllMocks();
  });

  it('go away on a swipe to Stores', async () => {
    await openProfile();
    expectBadges(true);
    const pager = screen.getByTestId('profile-pager');
    await fireEvent(pager, 'layout', { nativeEvent: { layout: { width: 400 } } });
    await fireEvent(screen.getByTestId('profile-pager-scroll'), 'momentumScrollEnd', {
      nativeEvent: { contentOffset: { x: 800 } },
    });
    expectBadges(false);
  });
});
