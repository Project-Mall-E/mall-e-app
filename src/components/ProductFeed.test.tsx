import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import ProductFeed, { SWIPE_HINT_KEY } from './ProductFeed';
import { Providers, makeProduct } from '../testUtils';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 24, left: 0, right: 0, bottom: 0 },
};

const Wrapper = ({ children }: { children: React.ReactNode }) => (
  <SafeAreaProvider initialMetrics={metrics}>
    <Providers>{children}</Providers>
  </SafeAreaProvider>
);

const multi = { ...makeProduct(1), item_image_links: ['https://a.test/1.png', 'https://a.test/2.png', 'https://a.test/3.png'] };
const products = [multi, makeProduct(2)];

const renderFeed = async (onProductPress = jest.fn()) => {
  await render(
    <ProductFeed products={products} onProductPress={onProductPress} onTagPress={jest.fn()} />,
    { wrapper: Wrapper },
  );
  return onProductPress;
};

describe('ProductFeed', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('shows a swipe hint on first use', async () => {
    await renderFeed();
    expect(await screen.findByText('Swipe up for the next product')).toBeTruthy();
  });

  it('hides the hint once it was seen before', async () => {
    await AsyncStorage.setItem(SWIPE_HINT_KEY, '1');
    await renderFeed();
    await waitFor(() => expect(screen.queryByText('Swipe up for the next product')).toBeNull());
  });

  it('labels photo position with a counter instead of bare dots', async () => {
    await renderFeed();
    expect(screen.getByText('1 / 3 photos')).toBeTruthy();
  });

  it('offers a heart that does not open the product', async () => {
    const onProductPress = await renderFeed();
    await fireEvent.press(screen.getAllByLabelText('Save to favorites')[0]);
    expect(onProductPress).not.toHaveBeenCalled();
    expect(await screen.findByLabelText('Remove from favorites')).toBeTruthy();
  });
});
