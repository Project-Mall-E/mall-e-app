import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
import HomeProductCard from './HomeProductCard';
import HomeProductCardSkeleton from './HomeProductCardSkeleton';
import { Providers, makeProduct } from '../testUtils';

const product = { ...makeProduct(1), tags: ['New Arrivals', 'Dresses'] };

describe('HomeProductCard', () => {
  it('shows the store, price, name and tags', async () => {
    await render(<HomeProductCard product={product} onPress={jest.fn()} />, { wrapper: Providers });
    expect(screen.getByText(product.price)).toBeTruthy();
    expect(screen.getByText(product.item_name)).toBeTruthy();
    expect(screen.getByLabelText('Search for Dresses')).toBeTruthy();
    expect(screen.getByLabelText(/^(Follow|Unfollow) /)).toBeTruthy();
  });

  it('shows gender tags with an apostrophe and searches with the stored tag', async () => {
    const onTagPress = jest.fn();
    await render(<HomeProductCard product={{ ...product, tags: ['Womens'] }} onPress={jest.fn()} onTagPress={onTagPress} />, {
      wrapper: Providers,
    });
    await fireEvent.press(screen.getByText("Women's"));
    expect(screen.getByLabelText("Search for Women's")).toBeTruthy();
    expect(onTagPress).toHaveBeenCalledWith('Womens');
  });

  it('opens details from the photo and the name', async () => {
    const onPress = jest.fn();
    await render(<HomeProductCard product={product} onPress={onPress} />, { wrapper: Providers });
    await fireEvent.press(screen.getByLabelText(`Open ${product.item_name}`));
    await fireEvent.press(screen.getByText(product.item_name));
    expect(onPress).toHaveBeenCalledTimes(2);
    expect(onPress).toHaveBeenCalledWith(product);
  });

  it('does not open details from the heart or the follow button', async () => {
    const onPress = jest.fn();
    await render(<HomeProductCard product={product} onPress={onPress} />, { wrapper: Providers });
    await fireEvent.press(screen.getByLabelText('Save to favorites'));
    await fireEvent.press(screen.getByLabelText(/^(Follow|Unfollow) /));
    expect(onPress).not.toHaveBeenCalled();
  });

  it('calls onTagPress with the pressed tag', async () => {
    const onTagPress = jest.fn();
    await render(<HomeProductCard product={product} onPress={jest.fn()} onTagPress={onTagPress} />, {
      wrapper: Providers,
    });
    await fireEvent.press(screen.getByLabelText('Search for Dresses'));
    expect(onTagPress).toHaveBeenCalledWith('Dresses');
  });
});

describe('HomeProductCardSkeleton', () => {
  it('renders', async () => {
    await render(<HomeProductCardSkeleton />, { wrapper: Providers });
    expect(screen.getByTestId('home-card-skeleton')).toBeTruthy();
  });
});
