import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
import ProductCard from './ProductCard';
import { Providers, makeProduct } from '../testUtils';

describe('ProductCard tags', () => {
  it('calls onTagPress with the pressed tag', async () => {
    const onTagPress = jest.fn();
    const product = { ...makeProduct(1), tags: ['New Arrivals', 'Dresses'] };
    await render(<ProductCard product={product} onPress={jest.fn()} onTagPress={onTagPress} />, {
      wrapper: Providers,
    });
    fireEvent.press(screen.getByLabelText('Search for Dresses'));
    expect(onTagPress).toHaveBeenCalledWith('Dresses');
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
