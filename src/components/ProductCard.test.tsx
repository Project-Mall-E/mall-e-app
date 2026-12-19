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
