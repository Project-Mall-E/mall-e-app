import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Toast from 'react-native-toast-message';
import AddToListSheet from './AddToListSheet';
import { Providers } from '../testUtils';
import { List, Product } from '../types';

jest.mock('react-native-toast-message', () => ({ __esModule: true, default: { show: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const KEY = '@mall_e_user_data';

const product: Product = {
  store: 'Gap',
  item_name: 'Blue shirt',
  item_image_link: 'https://example.test/shirt.jpg',
  item_link: 'https://example.test/shirt',
  price: '$20',
  tags: [],
};
const other: Product = { ...product, item_name: 'Red hat', item_link: 'https://example.test/hat' };

const list = (id: string, name: string, products: Product[]): List => ({
  id,
  name,
  products,
  createdAt: '2026-01-01T00:00:00.000Z',
});

const onClose = jest.fn();

const renderWith = async (lists: List[]) => {
  await AsyncStorage.setItem(
    KEY,
    JSON.stringify({ subscribedStores: [], favorites: [], lists, favoritesNewestFirst: true })
  );
  await render(<AddToListSheet product={product} visible onClose={onClose} />, { wrapper: Providers });
  await act(async () => {});
};

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
});

describe('AddToListSheet', () => {
  it('shows a message and a create button when there are no lists', async () => {
    await renderWith([]);
    expect(screen.getByText('No lists yet')).toBeTruthy();
    expect(screen.getByText('Create a list to save this product.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Create list' })).toBeTruthy();
  });

  it('adds the product to a list created from the sheet and names it', async () => {
    await renderWith([]);
    await fireEvent.press(screen.getByRole('button', { name: 'Create list' }));
    await fireEvent.changeText(screen.getByPlaceholderText('List name'), '  Summer ');
    await fireEvent.press(screen.getByText('Create'));

    expect(screen.getByLabelText('Summer, already added')).toBeTruthy();
    expect(onClose).toHaveBeenCalled();
    expect(Toast.show).toHaveBeenCalledWith(expect.objectContaining({ text1: 'Added to Summer' }));
  });

  it('marks only the list that already holds the product', async () => {
    await renderWith([list('1', 'Gifts', [product]), list('2', 'Work', [other])]);
    expect(screen.getByLabelText('Gifts, already added')).toBeDisabled();
    expect(screen.getByLabelText('Add to Work')).toBeEnabled();
    expect(screen.getAllByText('Added')).toHaveLength(1);
  });

  it('confirms an add to an existing list and names it', async () => {
    await renderWith([list('1', 'Gifts', []), list('2', 'Work', [])]);
    await fireEvent.press(screen.getByLabelText('Add to Work'));

    expect(screen.getByLabelText('Work, already added')).toBeTruthy();
    expect(screen.getByLabelText('Add to Gifts')).toBeTruthy();
    expect(onClose).toHaveBeenCalled();
    expect(Toast.show).toHaveBeenCalledWith(expect.objectContaining({ text1: 'Added to Work' }));
  });

  it('does nothing when a list that holds the product is tapped', async () => {
    await renderWith([list('1', 'Gifts', [product])]);
    await fireEvent.press(screen.getByLabelText('Gifts, already added'));
    expect(onClose).not.toHaveBeenCalled();
    expect(Toast.show).not.toHaveBeenCalled();
  });
});
