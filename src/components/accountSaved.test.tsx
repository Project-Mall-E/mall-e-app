import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Toast from 'react-native-toast-message';
import ProfileSavedSection from './ProfileSavedSection';
import ProductCard from './ProductCard';
import { SavedItemsNotices } from './SavedItemsNotices';
import { ThemeProvider } from '../context/ThemeContext';
import { UserProvider } from '../context/UserContext';
import { createAccountSavedItemsStore } from '../lib/accountSavedItems';
import { SavedItemsStore } from '../lib/savedItems';
import { makeProduct } from '../testUtils';
import { catalogRow, createFakeAccount } from '../testUtils/fakeAccount';

jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ navigate: jest.fn() }),
  useFocusEffect: () => {},
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const settle = () =>
  act(async () => {
    for (let i = 0; i < 20; i++) await new Promise((resolve) => setImmediate(resolve));
  });

let store: SavedItemsStore;
let show: jest.SpyInstance;

beforeEach(async () => {
  await AsyncStorage.clear();
  show = jest.spyOn(Toast, 'show').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  store.close();
  jest.restoreAllMocks();
});

const setUp = async (element: React.ReactElement) => {
  const account = createFakeAccount();
  account.tables.profiles = [{ id: 'account-a', onboarded_at: '2026-01-01' }];
  account.tables.products = [catalogRow(1, 7)];
  account.tables.product_favorites = [1, 2].map((n) => ({
    user_id: 'account-a',
    item_link: makeProduct(n).item_link,
    item_name: `Item ${n}`,
    item_image_link: null,
    store: `Store${n}`,
    price_text: `$${n}.00`,
    created_at: `2026-01-0${3 - n}`,
  }));
  store = createAccountSavedItemsStore(account.client);
  await render(
    <ThemeProvider>
      <UserProvider userId="account-a" savedItemsStore={store}>
        {element}
        <SavedItemsNotices />
      </UserProvider>
    </ThemeProvider>
  );
  await settle();
  return account;
};

it('shows the account favorites, with the current price and the one that left the catalog', async () => {
  await setUp(<ProfileSavedSection contentTab="favorites" />);

  expect(screen.getByRole('button', { name: /Item 1, price \$7\.00$/ })).toBeTruthy();
  expect(screen.getByRole('button', { name: /Item 2.*No longer available/ })).toBeTruthy();
  expect(screen.getAllByText('No longer available')).toHaveLength(1);
});

it('removes a favorite with the heart button, and says when that is not sent yet', async () => {
  const account = await setUp(<ProductCard product={makeProduct(1)} onPress={jest.fn()} />);

  account.state.offline = true;
  await fireEvent.press(screen.getByRole('button', { name: 'Remove from favorites' }));
  await settle();

  expect(screen.getByRole('button', { name: 'Save to favorites' })).toBeTruthy();
  expect(show.mock.calls.map(([options]) => options.text1)).toEqual([
    'Not saved to your account yet',
  ]);
  expect(account.tables.product_favorites).toHaveLength(2);
});
