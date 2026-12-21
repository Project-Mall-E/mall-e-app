import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import ProfileSavedSection from './ProfileSavedSection';
import { Providers, TEST_USER_ID, makeProduct } from '../testUtils';

const mockNavigate = jest.fn();
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: mockNavigate }) }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const KEY = `@mall_e_user_data:${TEST_USER_ID}`;
const first = makeProduct(1);
const second = makeProduct(2);
const createdAt = '2026-01-01T00:00:00.000Z';

const saved = async () => JSON.parse((await AsyncStorage.getItem(KEY)) as string);

const openList = async () => {
  await AsyncStorage.setItem(
    KEY,
    JSON.stringify({
      subscribedStores: [],
      favorites: [first],
      lists: [
        { id: 'a', name: 'Summer', products: [first, second], createdAt },
        { id: 'b', name: 'Winter', products: [first], createdAt },
      ],
      favoritesNewestFirst: true,
    })
  );
  await render(<ProfileSavedSection contentTab="lists" />, { wrapper: Providers });
  await act(async () => {});
  await fireEvent.press(screen.getByText('Summer'));
};

const enterEditMode = () => fireEvent(screen.getByText(first.item_name), 'longPress');
const removeButtons = () => screen.queryAllByRole('button', { name: 'Remove from list' });

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
});

describe('ProfileSavedSection list view', () => {
  it('shows the remove control only after a long press', async () => {
    await openList();
    expect(removeButtons()).toHaveLength(0);
    await enterEditMode();
    expect(removeButtons()).toHaveLength(2);
  });

  it('removes one product from this list only and updates the count', async () => {
    await openList();
    expect(screen.getByText('2 items')).toBeTruthy();
    await enterEditMode();
    await fireEvent.press(removeButtons()[0]);

    expect(screen.getByText('1 item')).toBeTruthy();
    expect(screen.queryByText(first.item_name)).toBeNull();
    expect(screen.getByText(second.item_name)).toBeTruthy();
    const data = await saved();
    expect(data.lists[0].products).toEqual([second]);
    expect(data.lists[1].products).toEqual([first]);
    expect(data.favorites).toEqual([first]);
  });

  it('shows the empty state and ends edit mode after the last product', async () => {
    await openList();
    await enterEditMode();
    await fireEvent.press(removeButtons()[0]);
    await fireEvent.press(removeButtons()[0]);

    expect(screen.getByText('0 items')).toBeTruthy();
    expect(screen.getByText('This list is empty')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Done editing list' })).toBeNull();
  });

  it('does not open a product in edit mode, and Done leaves edit mode', async () => {
    await openList();
    await enterEditMode();
    await fireEvent.press(screen.getByText(second.item_name));
    expect(mockNavigate).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByRole('button', { name: 'Done editing list' }));
    expect(removeButtons()).toHaveLength(0);
    await fireEvent.press(screen.getByText(second.item_name));
    expect(mockNavigate).toHaveBeenCalledWith('ProductDetail', { product: second });
  });

  it('starts out of edit mode when the list is opened again', async () => {
    await openList();
    await enterEditMode();
    await fireEvent.press(screen.getByRole('button', { name: 'Back to lists' }));
    await fireEvent.press(screen.getByText('Summer'));
    expect(removeButtons()).toHaveLength(0);
  });
});
