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
  await measureFeed();
  return onProductPress;
};

// The cards wait for the feed's measured size.
const measureFeed = () =>
  fireEvent(screen.getByTestId('explore-feed-container'), 'layout', {
    nativeEvent: { layout: { width: 360, height: 720 } },
  });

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

  it('shows each kind of price', async () => {
    const onSale = { ...makeProduct(3), price: '$70', original_price: '$100', on_sale: true };
    const noOriginal = { ...makeProduct(4), price: '$30', on_sale: true };
    const plain = makeProduct(5);
    // Before it scrolls, the list draws two cards, so the third comes in a second pass.
    const feed = (list: ReturnType<typeof makeProduct>[]) => (
      <ProductFeed products={list} onProductPress={jest.fn()} onTagPress={jest.fn()} />
    );
    const view = await render(feed([onSale, noOriginal]), { wrapper: Wrapper });
    await measureFeed();
    expect(screen.getByLabelText('Price $70, original price $100')).toBeTruthy();
    expect(screen.getByLabelText('Price $30, on sale')).toBeTruthy();
    // Only the product on sale that has an original price shows the badge.
    expect(screen.getAllByText('Sale')).toHaveLength(1);
    await view.rerender(feed([plain]));
    expect(screen.getByLabelText('Price $5.00')).toBeTruthy();
  });
});

describe('ProductFeed tags', () => {
  it('makes only a tag that search can show a button', async () => {
    const onTagPress = jest.fn();
    const product = { ...makeProduct(1), tags: ['Tops', 'New Arrivals'] };
    await render(<ProductFeed products={[product]} onProductPress={jest.fn()} onTagPress={onTagPress} />, {
      wrapper: Wrapper,
    });
    await measureFeed();
    await fireEvent.press(screen.getByRole('button', { name: '#Tops' }));
    expect(onTagPress).toHaveBeenCalledWith('Tops');
    expect(screen.queryByRole('button', { name: '#New Arrivals' })).toBeNull();
    expect(screen.getByText('#New Arrivals')).toBeTruthy();
  });
});

describe('ProductFeed gallery photos', () => {
  const gallery = (n: number) => ({
    ...makeProduct(n),
    item_image_links: Array.from({ length: 10 }, (_, i) => `https://a.test/${n}-${i}.png`),
  });
  const loaded = () =>
    screen.container
      .queryAll(node => node.type === 'ViewManagerAdapter_ExpoImage' || node.props.source?.[0]?.uri)
      .map(node => node.props.source[0].uri as string)
      .sort();
  // The list draws pages past its first two only once it knows its size.
  const sizeGallery = async () => {
    const list = screen.getAllByTestId('explore-gallery')[0];
    await fireEvent(list, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 360, height: 720 } } });
    await fireEvent(list, 'contentSizeChange', 3600, 720);
  };
  const swipe = (offsetX: number) =>
    fireEvent.scroll(screen.getAllByTestId('explore-gallery')[0], {
      nativeEvent: {
        contentOffset: { x: offsetX, y: 0 },
        contentSize: { width: 3600, height: 720 },
        layoutMeasurement: { width: 360, height: 720 },
      },
    });

  it('loads two photos of the product on screen, one of its neighbor, and more on a swipe', async () => {
    await render(
      <ProductFeed products={[gallery(1), gallery(2)]} onProductPress={jest.fn()} onTagPress={jest.fn()} />,
      { wrapper: Wrapper },
    );
    expect(loaded()).toEqual([]);
    await measureFeed();
    await sizeGallery();
    expect(loaded()).toEqual(['https://a.test/1-0.png', 'https://a.test/1-1.png', 'https://a.test/2-0.png']);

    await swipe(360);
    await waitFor(() => expect(loaded()).toEqual([
      'https://a.test/1-0.png', 'https://a.test/1-1.png', 'https://a.test/1-2.png', 'https://a.test/2-0.png',
    ]));
    expect(screen.getAllByText('1 / 10 photos')).toHaveLength(2);
  });
});
