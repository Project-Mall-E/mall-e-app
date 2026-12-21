import React from 'react';
import { render, screen } from '@testing-library/react-native';
import HomeProductCard from './HomeProductCard';
import ProductCard from './ProductCard';
import { Providers, makeProduct } from '../testUtils';

const sale = { ...makeProduct(1), price: '$70', original_price: '$100', on_sale: true };
const plain = makeProduct(2);

describe.each([
  ['HomeProductCard', HomeProductCard],
  ['ProductCard', ProductCard],
])('%s sale price', (_name, Card) => {
  it('shows the icon, both prices and no Was or Now', async () => {
    await render(<Card product={sale} onPress={jest.fn()} />, { wrapper: Providers });
    expect(screen.getByLabelText('On sale')).toBeTruthy();
    expect(screen.getByLabelText('Price $70, original price $100')).toBeTruthy();
    expect(screen.getByText('$70')).toBeTruthy();
    expect(screen.getByText('$100')).toHaveStyle({ textDecorationLine: 'line-through' });
    expect(screen.queryByText(/\b(was|now)\b/i)).toBeNull();
  });

  it('shows only the price when not on sale', async () => {
    await render(<Card product={plain} onPress={jest.fn()} />, { wrapper: Providers });
    expect(screen.queryByLabelText('On sale')).toBeNull();
    expect(screen.getByLabelText(`Price ${plain.price}`)).toBeTruthy();
    expect(screen.getByText(plain.price)).toBeTruthy();
  });
});
