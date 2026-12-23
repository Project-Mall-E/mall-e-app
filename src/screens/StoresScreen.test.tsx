import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import StoresScreen from './StoresScreen';
import { markBadgeSeen } from '../hooks/useNewStores';
import { seenStoresKey } from '../lib/seenStoresKey';
import { Providers, TEST_USER_ID } from '../testUtils';

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
  useSafeAreaInsets: () => ({ top: 0, left: 0, right: 0, bottom: 0 }),
}));

const mockUseStores = jest.fn();
jest.mock('../hooks/useStores', () => ({ useStores: () => mockUseStores() }));

const KEY = '@mall_e_user_data';
const ready = (stores: string[]) => ({ stores, loading: false, error: null, refetch: jest.fn() });

const renderScreen = async (followed: string[] = []) => {
  await AsyncStorage.setItem(
    KEY,
    JSON.stringify({ subscribedStores: followed, favorites: [], lists: [], favoritesNewestFirst: true })
  );
  await render(<StoresScreen />, { wrapper: Providers });
  await act(async () => {});
};

beforeEach(async () => {
  await AsyncStorage.clear();
  mockUseStores.mockReset();
});

describe('StoresScreen', () => {
  it('lists stores A to Z by display name with letter headers', async () => {
    mockUseStores.mockReturnValue(ready(['zara', 'AmericanEagle', 'american-apparel', '7-eleven']));
    await renderScreen();
    expect(screen.getAllByTestId(/^stores-header-/).map((n) => n.props.testID.slice(-1))).toEqual(['A', 'Z', '#']);
    expect(screen.getByText('American Apparel')).toBeTruthy();
    expect(screen.getByText('Zara')).toBeTruthy();
  });

  it('filters as the user types and offers Clear search when nothing matches', async () => {
    mockUseStores.mockReturnValue(ready(['Nike', 'Zara']));
    await renderScreen();
    await fireEvent.changeText(screen.getByPlaceholderText('Search stores'), 'nik');
    expect(screen.getByText('Nike')).toBeTruthy();
    expect(screen.queryByText('Zara')).toBeNull();
    await fireEvent.changeText(screen.getByPlaceholderText('Search stores'), 'qqq');
    expect(screen.getByText('No stores match "qqq"')).toBeTruthy();
    await fireEvent.press(screen.getByText('Clear search'));
    expect(screen.getByText('Zara')).toBeTruthy();
  });

  it('follows on tap and the Following toggle shows only followed stores', async () => {
    mockUseStores.mockReturnValue(ready(['Nike', 'Zara']));
    await renderScreen(['Zara']);
    await fireEvent.press(screen.getByLabelText('Follow Nike'));
    expect(screen.getByLabelText('Following Nike. Tap to unfollow.')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Following Nike. Tap to unfollow.'));
    expect(screen.getByLabelText('Follow Nike')).toBeTruthy();
    await fireEvent.press(screen.getByRole('tab', { name: 'Following' }));
    expect(screen.getByText('Zara')).toBeTruthy();
    expect(screen.queryByText('Nike')).toBeNull();
  });

  it('finds a joined name with or without the space and keeps its follow state', async () => {
    mockUseStores.mockReturnValue(ready(['AmericanEagle', 'Zara']));
    await renderScreen(['AmericanEagle']);
    for (const query of ['american eagle', 'americaneagle']) {
      await fireEvent.changeText(screen.getByPlaceholderText('Search stores'), query);
      expect(screen.getByLabelText('Following American Eagle. Tap to unfollow.')).toBeTruthy();
      expect(screen.queryByText('Zara')).toBeNull();
    }
  });

  it('shows an empty Following state when no store is followed', async () => {
    mockUseStores.mockReturnValue(ready(['Nike']));
    await renderScreen();
    await fireEvent.press(screen.getByRole('tab', { name: 'Following' }));
    expect(screen.getByText('You are not following any stores')).toBeTruthy();
    await fireEvent.press(screen.getByText('Show all stores'));
    expect(screen.getByText('Nike')).toBeTruthy();
  });

  it('shows the A to Z index only for 20 or more stores', async () => {
    const many = Array.from({ length: 20 }, (_, i) => `Store${String.fromCharCode(65 + i)}`);
    mockUseStores.mockReturnValue(ready(many.slice(0, 19)));
    await renderScreen();
    expect(screen.queryByTestId('stores-index')).toBeNull();
    mockUseStores.mockReturnValue(ready(many));
    await render(<StoresScreen />, { wrapper: Providers });
    await act(async () => {});
    expect(screen.getByTestId('stores-index')).toBeTruthy();
  });

  it('shows a loading state', async () => {
    mockUseStores.mockReturnValue({ stores: [], loading: true, error: null, refetch: jest.fn() });
    await renderScreen();
    expect(screen.getByLabelText('Loading stores')).toBeTruthy();
  });

  it('shows an error state and Retry calls refetch', async () => {
    const refetch = jest.fn();
    mockUseStores.mockReturnValue({ stores: [], loading: false, error: 'Could not load stores.', refetch });
    await renderScreen();
    await fireEvent.press(screen.getByText('Retry'));
    expect(refetch).toHaveBeenCalled();
  });

  it('labels a new store after the badges are gone, and not on the next visit', async () => {
    await AsyncStorage.setItem(seenStoresKey(TEST_USER_ID), JSON.stringify({ badge: ['Nike'], label: ['Nike'] }));
    mockUseStores.mockReturnValue(ready(['Nike', 'Zara']));
    await renderScreen();
    await act(async () => markBadgeSeen());
    expect(screen.getAllByText('New', { includeHiddenElements: true })).toHaveLength(1);
    expect(screen.getByLabelText('Zara, New')).toBeTruthy();
    expect(screen.queryByLabelText('Nike, New')).toBeNull();

    await screen.unmount();
    await render(<StoresScreen />, { wrapper: Providers });
    await act(async () => {});
    expect(screen.getByText('Zara')).toBeTruthy();
    expect(screen.queryByText('New', { includeHiddenElements: true })).toBeNull();
  });
});
