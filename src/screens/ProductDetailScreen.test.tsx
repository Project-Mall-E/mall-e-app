import React from 'react';
import { Linking } from 'react-native';
import { render, screen, fireEvent } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import ProductDetailScreen from './ProductDetailScreen';
import { Providers, makeProduct } from '../testUtils';

const mockProduct = { ...makeProduct(1), price: '$70', original_price: '$100', on_sale: true };

jest.mock('@react-navigation/native', () => ({
  useRoute: () => ({ params: { product: mockProduct } }),
}));
jest.mock('../components/AddToListSheet', () => () => null);

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

const renderScreen = () =>
  render(<ProductDetailScreen />, {
    wrapper: ({ children }: { children: React.ReactNode }) => (
      <SafeAreaProvider initialMetrics={metrics}>
        <Providers>{children}</Providers>
      </SafeAreaProvider>
    ),
  });

describe('ProductDetailScreen', () => {
  it('opens the store from Shop now and from Open in store', async () => {
    jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(true);
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await renderScreen();
    await fireEvent.press(screen.getByText('Shop now'));
    await fireEvent.press(screen.getByLabelText('Open in store'));
    expect(openURL.mock.calls).toEqual([[mockProduct.item_link], [mockProduct.item_link]]);
  });

  it('keeps Favorite and Add to list, and shows both prices', async () => {
    await renderScreen();
    expect(screen.getByLabelText('Add to list')).toBeTruthy();
    expect(screen.getByLabelText('Price $70, original price $100')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Save to favorites'));
    expect(await screen.findByLabelText('Remove from favorites')).toBeTruthy();
  });
});
