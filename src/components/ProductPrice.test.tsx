import React from 'react';
import { render, screen } from '@testing-library/react-native';
import ProductCard from './ProductCard';
import { Providers, makeProduct } from '../testUtils';

const sale = { ...makeProduct(1), price: '$70', original_price: '$100', on_sale: true };
const plain = makeProduct(2);

describe.each([['ProductCard', ProductCard]])('%s sale price', (_name, Card) => {
  it('reads and shows both prices and no Was or Now', async () => {
    await render(<Card product={sale} onPress={jest.fn()} />, { wrapper: Providers });
    expect(screen.getByLabelText('Store1, Item 1, Price $70, original price $100')).toBeTruthy();
    expect(screen.getByText('$70')).toBeTruthy();
    expect(screen.getByText('$100')).toHaveStyle({ textDecorationLine: 'line-through' });
    expect(screen.queryByText(/\b(was|now)\b/i)).toBeNull();
  });

  it('shows only the price when not on sale', async () => {
    await render(<Card product={plain} onPress={jest.fn()} />, { wrapper: Providers });
    expect(screen.getByLabelText(`Store2, Item 2, Price ${plain.price}`)).toBeTruthy();
    expect(screen.getByText(plain.price)).toBeTruthy();
  });
});
