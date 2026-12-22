import React from 'react';
import { render, screen } from '@testing-library/react-native';
import ProductCard from './ProductCard';
import ProductPrice from './ProductPrice';
import { Providers, makeProduct } from '../testUtils';

const sale = { ...makeProduct(1), price: '$70', original_price: '$100', on_sale: true };
const plain = makeProduct(2);
const saleNoOriginal = { ...makeProduct(3), price: '$30', on_sale: true };

const renderPrice = (product: typeof plain) =>
  render(<ProductPrice product={product} color="#000000" secondaryColor="#555555" />);

describe('ProductPrice', () => {
  it('crosses out the original price of a sale', async () => {
    await renderPrice(sale);
    expect(screen.getByLabelText('Price $70, original price $100')).toBeTruthy();
    expect(screen.getByText('$100')).toHaveStyle({ textDecorationLine: 'line-through' });
    expect(screen.queryByText('Sale')).toBeNull();
  });

  it('says Sale when there is no original price', async () => {
    await renderPrice(saleNoOriginal);
    expect(screen.getByLabelText('Price $30, on sale')).toBeTruthy();
    expect(screen.getByText('Sale')).toBeTruthy();
  });

  it('shows only the price when not on sale', async () => {
    await renderPrice(plain);
    expect(screen.getByLabelText(`Price ${plain.price}`)).toBeTruthy();
    expect(screen.queryByText('Sale')).toBeNull();
  });
});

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
