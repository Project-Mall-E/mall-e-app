import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
import ProductCard from './ProductCard';
import { Providers, makeProduct } from '../testUtils';

describe('ProductCard', () => {
  const product = { ...makeProduct(1), store: 'princess-polly', item_name: 'Linen Dress', price: '$40', tags: ['Dresses'] };
  const label = 'Princess Polly, Linen Dress, Price $40';

  it('shows the store, name and price, and no tags', async () => {
    await render(<ProductCard product={product} onPress={jest.fn()} />, { wrapper: Providers });
    expect(screen.getByText('Princess Polly')).toBeTruthy();
    expect(screen.getByText('Linen Dress')).toBeTruthy();
    expect(screen.getByText('$40')).toBeTruthy();
    expect(screen.queryByText('Dresses')).toBeNull();
  });

  it('saves from the heart without opening the product', async () => {
    const onPress = jest.fn();
    await render(<ProductCard product={product} onPress={onPress} />, { wrapper: Providers });
    await fireEvent.press(screen.getByRole('button', { name: 'Save to favorites' }));
    expect(screen.getByRole('button', { name: 'Remove from favorites' })).toBeTruthy();
    expect(onPress).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: label }));
    expect(onPress).toHaveBeenCalledWith(product);
  });

  it('swaps the heart for the remove control in edit mode, which does not open the product', async () => {
    const onPress = jest.fn();
    const onRemove = jest.fn();
    await render(
      <ProductCard product={product} onPress={onPress} removeEditMode onRemove={onRemove} removeLabel="Remove from list" />,
      { wrapper: Providers },
    );
    expect(screen.queryByLabelText('Save to favorites')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Remove from list'));
    await fireEvent.press(screen.getByLabelText(label));
    expect(onRemove).toHaveBeenCalledWith(product);
    expect(onPress).not.toHaveBeenCalled();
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

describe('ProductCard price drop', () => {
  const product = { ...makeProduct(1), store: 'princess-polly', item_name: 'Linen Dress', price: '$40', saved_price: '$55' };

  it.each(['default', 'imageOnly'] as const)('marks the %s tile and says it', async (variant) => {
    await render(<ProductCard product={product} onPress={jest.fn()} variant={variant} />, { wrapper: Providers });
    expect(screen.getByText('Price dropped')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Linen Dress.*, Price dropped$/ })).toBeTruthy();
  });

  it('has no mark when the price is the same', async () => {
    await render(<ProductCard product={{ ...product, saved_price: '$40' }} onPress={jest.fn()} />, { wrapper: Providers });
    expect(screen.queryByText('Price dropped')).toBeNull();
    expect(screen.queryByLabelText(/Price dropped/)).toBeNull();
  });
});
