import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import ProfileStoresSection from './ProfileStoresSection';
import { Providers } from '../testUtils';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: mockNavigate }),
}));

const KEY = '@mall_e_user_data';

const renderWithStores = async (stores: string[]) => {
  await AsyncStorage.setItem(
    KEY,
    JSON.stringify({ subscribedStores: stores, favorites: [], lists: [], favoritesNewestFirst: true })
  );
  await render(<ProfileStoresSection />, { wrapper: Providers });
  await act(async () => {});
};

beforeEach(async () => {
  await AsyncStorage.clear();
  mockNavigate.mockClear();
});

describe('ProfileStoresSection', () => {
  it('lists the followed stores', async () => {
    await renderWithStores(['Nike', 'Zara']);
    expect(screen.getByText('Nike')).toBeTruthy();
    expect(screen.getByText('Zara')).toBeTruthy();
    expect(screen.getAllByText('Following')).toHaveLength(2);
  });

  it('shows the empty state and sends the user to Stores', async () => {
    await renderWithStores([]);
    expect(screen.getByText('No stores yet')).toBeTruthy();
    await fireEvent.press(screen.getByText('Find stores'));
    expect(mockNavigate).toHaveBeenCalledWith('Stores');
  });

  it('opens the Stores screen from the Browse all stores row', async () => {
    await renderWithStores(['Nike']);
    await fireEvent.press(screen.getByLabelText('Browse all stores'));
    expect(mockNavigate).toHaveBeenCalledWith('Stores');
  });

  it('toggles follow state and keeps the store listed after an unfollow', async () => {
    await renderWithStores(['Nike']);

    await fireEvent.press(screen.getByLabelText('Following Nike. Tap to unfollow.'));
    expect(screen.getByText('Nike')).toBeTruthy();
    expect(screen.getByText('Follow')).toBeTruthy();
    expect(screen.queryByText('Following')).toBeNull();

    await fireEvent.press(screen.getByLabelText('Follow Nike'));
    expect(screen.getByText('Following')).toBeTruthy();
    expect(screen.queryByText('Follow')).toBeNull();
  });
});
