import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
import ProductCard from './ProductCard';
import { Providers, makeProduct } from '../testUtils';

describe('ProductCard tags', () => {
  // The test environment's own font scale is 2, so each test sets the one it means.
  const atFontScale = (fontScale: number) =>
    jest
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      .spyOn(require('react-native/Libraries/Utilities/useWindowDimensions'), 'default')
      .mockReturnValue({ width: 412, height: 915, scale: 1, fontScale });
  afterEach(() => jest.restoreAllMocks());

  it('calls onTagPress with the pressed tag', async () => {
    atFontScale(1);
    const onTagPress = jest.fn();
    const product = { ...makeProduct(1), tags: ['New Arrivals', 'Dresses'] };
    await render(<ProductCard product={product} onPress={jest.fn()} onTagPress={onTagPress} />, {
      wrapper: Providers,
    });
    fireEvent.press(screen.getByLabelText('Search for Dresses'));
    expect(onTagPress).toHaveBeenCalledWith('Dresses');
  });

  it('shows one tag at a large font size, so none is cut off', async () => {
    atFontScale(1.3);
    const product = { ...makeProduct(1), tags: ['New Arrivals', 'Dresses'] };
    await render(<ProductCard product={product} onPress={jest.fn()} />, { wrapper: Providers });
    expect(screen.getByLabelText('Search for New Arrivals')).toBeTruthy();
    expect(screen.queryByLabelText('Search for Dresses')).toBeNull();
  });
});

describe('ProductCard image-only tile', () => {
  const product = { ...makeProduct(1), store: 'princess-polly', item_name: 'Linen Dress', price: '$40' };

  it('is a button that reads the store, product name and price', async () => {
    const onPress = jest.fn();
    await render(<ProductCard product={product} onPress={onPress} variant="imageOnly" />, {
      wrapper: Providers,
    });
    fireEvent.press(screen.getByRole('button', { name: 'Princess Polly, Linen Dress, price $40' }));
    expect(onPress).toHaveBeenCalledWith(product);
  });

  it('reads the original price of a sale product', async () => {
    const onSale = { ...product, on_sale: true, original_price: '$55' };
    await render(<ProductCard product={onSale} onPress={jest.fn()} variant="imageOnly" />, {
      wrapper: Providers,
    });
    expect(
      screen.getByLabelText('Princess Polly, Linen Dress, price $40, original price $55'),
    ).toBeTruthy();
  });

  it('names the product on the remove control in edit mode', async () => {
    const onRemove = jest.fn();
    await render(
      <ProductCard
        product={product}
        onPress={jest.fn()}
        variant="imageOnly"
        removeEditMode
        onRemove={onRemove}
        removeLabel="Remove from favorites"
      />,
      { wrapper: Providers },
    );
    fireEvent.press(screen.getByLabelText('Remove from favorites: Princess Polly, Linen Dress'));
    expect(onRemove).toHaveBeenCalledWith(product);
  });
});
