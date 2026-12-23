import React from 'react';
import { Alert, Linking } from 'react-native';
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
  // Linking comes mocked by the preset, so its calls carry over unless cleared.
  beforeEach(() => jest.clearAllMocks());

  it('has one button that opens the store', async () => {
    jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(true);
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await renderScreen();
    expect(screen.getAllByRole('link')).toHaveLength(1);
    await fireEvent.press(screen.getByText('Shop now'));
    expect(openURL.mock.calls).toEqual([[mockProduct.item_link]]);
  });

  it('tells the user when the link cannot open', async () => {
    jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(false);
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await renderScreen();
    await fireEvent.press(screen.getByText('Shop now'));
    expect(alert.mock.calls).toEqual([['Error', 'Failed to open link']]);
    expect(openURL).not.toHaveBeenCalled();
  });

  it('tells the user when opening the link fails', async () => {
    jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(true);
    jest.spyOn(Linking, 'openURL').mockRejectedValue(new Error('no handler'));
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await renderScreen();
    await fireEvent.press(screen.getByText('Shop now'));
    expect(alert.mock.calls).toEqual([['Error', 'Failed to open link']]);
  });

  it.each([
    'intent://scan/#Intent;end',
    'tel:+15550100',
    'javascript:alert(1)',
    'http://example.test/item/1',
  ])('refuses %s without asking the system to open it', async (link) => {
    const stored = mockProduct.item_link;
    mockProduct.item_link = link;
    const canOpenURL = jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(true);
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await renderScreen();
    await fireEvent.press(screen.getByText('Shop now'));
    mockProduct.item_link = stored;
    expect(alert.mock.calls).toEqual([['Error', 'Failed to open link']]);
    expect(canOpenURL).not.toHaveBeenCalled();
    expect(openURL).not.toHaveBeenCalled();
  });

  it('keeps Favorite and Add to list, and shows both prices', async () => {
    await renderScreen();
    expect(screen.getByLabelText('Add to list')).toBeTruthy();
    expect(screen.getByLabelText('Price $70, original price $100')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Save to favorites'));
    expect(await screen.findByLabelText('Remove from favorites')).toBeTruthy();
  });
});
