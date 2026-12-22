import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import DiscoverySection from './DiscoverySection';
import { Providers, makeProduct } from '../testUtils';

beforeEach(async () => {
  await AsyncStorage.clear();
});

const renderSection = async (props: Partial<React.ComponentProps<typeof DiscoverySection>>) => {
  const onProductPress = jest.fn();
  await render(
    <DiscoverySection title="New Items" products={[]} onProductPress={onProductPress} {...props} />,
    { wrapper: Providers }
  );
  await act(async () => {});
  return onProductPress;
};

describe('DiscoverySection', () => {
  it('shows name, store and price on each card', async () => {
    await renderSection({ products: [makeProduct(1), makeProduct(2)] });
    expect(screen.getByText('Item 1')).toBeTruthy();
    expect(screen.getByText('$2.00')).toBeTruthy();
    expect(screen.getByText('Store1')).toBeTruthy();
  });

  it('shows a joined store name with its space', async () => {
    await renderSection({ products: [{ ...makeProduct(1), store: 'BrandyMelville' }] });
    expect(screen.getByText('Brandy Melville')).toBeTruthy();
  });

  it('has a favorite action per card', async () => {
    await renderSection({ products: [makeProduct(1), makeProduct(2)] });
    expect(screen.getAllByLabelText('Add to favorites')).toHaveLength(2);
    await fireEvent.press(screen.getAllByLabelText('Add to favorites')[0]);
    expect(screen.getAllByLabelText('Remove from favorites')).toHaveLength(1);
  });

  it('opens the product when the card is pressed', async () => {
    const onPress = await renderSection({ products: [makeProduct(3)] });
    await fireEvent.press(screen.getByText('Item 3'));
    expect(onPress).toHaveBeenCalledWith(makeProduct(3));
  });

  it('shows skeleton cards while loading, not the empty message', async () => {
    await renderSection({ loading: true, emptyMessage: 'Nothing here' });
    expect(screen.getAllByTestId('discovery-skeleton').length).toBeGreaterThan(0);
    expect(screen.queryByText('Nothing here')).toBeNull();
  });

  it('shows the empty message when there are no products', async () => {
    await renderSection({ emptyMessage: 'Nothing here' });
    expect(screen.getByText('Nothing here')).toBeTruthy();
  });

  it('shows the eyebrow only when given', async () => {
    await renderSection({ products: [makeProduct(1)], eyebrow: 'For you' });
    expect(screen.getByText('For you')).toBeTruthy();
  });
});
