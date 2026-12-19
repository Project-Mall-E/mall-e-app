import React from 'react';
import { render, screen, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import StoreFollowButton from './StoreFollowButton';
import { Providers } from '../testUtils';

const KEY = '@mall_e_user_data';

const renderFor = async (stores: string[]) => {
  await AsyncStorage.setItem(
    KEY,
    JSON.stringify({ subscribedStores: stores, favorites: [], lists: [], favoritesNewestFirst: true })
  );
  await render(<StoreFollowButton store="Nike" color="#000" />, { wrapper: Providers });
  await act(async () => {});
};

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('StoreFollowButton', () => {
  it('shows the word Following when the store is followed', async () => {
    await renderFor(['Nike']);
    expect(screen.getByText('Following')).toBeTruthy();
    expect(screen.getByLabelText('Unfollow Nike')).toBeTruthy();
  });

  it('shows no Following text when the store is not followed', async () => {
    await renderFor(['Zara']);
    expect(screen.queryByText('Following')).toBeNull();
    expect(screen.getByLabelText('Follow Nike')).toBeTruthy();
  });
});
