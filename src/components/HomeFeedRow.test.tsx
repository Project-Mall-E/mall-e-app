import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
import { HomeFeedRow, HomeFeedRowSkeleton } from './HomeFeedRow';
import { lightColors } from '../context/ThemeContext';
import { Providers, makeProduct } from '../testUtils';

jest.mock('@expo/vector-icons', () => {
  const { View } = jest.requireActual('react-native');
  return {
    Ionicons: ({ name, color }: { name: string; color: string }) => <View testID={`icon-${name}`} style={{ backgroundColor: color }} />,
  };
});

const sale = { ...makeProduct(1), store: 'AmericanEagle', price: '$70', original_price: '$100', on_sale: true };
const group = {
  type: 'group' as const,
  key: 'g',
  largeSide: 'left' as const,
  large: sale,
  small: [makeProduct(2), makeProduct(3)] as [ReturnType<typeof makeProduct>, ReturnType<typeof makeProduct>],
};
const saleLabel = 'American Eagle, Item 1, Price $70, original price $100';

const renderGroup = async () => {
  const onPress = jest.fn();
  await render(<HomeFeedRow row={group} onProductPress={onPress} />, { wrapper: Providers });
  return onPress;
};

describe('HomeFeedRow', () => {
  it('shows the store on the large product only, and the old price crossed out', async () => {
    await renderGroup();
    expect(screen.getByText('American Eagle')).toBeTruthy();
    expect(screen.queryByText('Store2')).toBeNull();
    expect(screen.getByText('Item 2')).toBeTruthy();
    expect(screen.getByText('$100')).toHaveStyle({ textDecorationLine: 'line-through' });
  });

  it('reads store, name and prices to a screen reader', async () => {
    await renderGroup();
    expect(screen.getByLabelText(saleLabel)).toBeTruthy();
    expect(screen.getByLabelText('Store3, Item 3, Price $3.00')).toBeTruthy();
  });

  it('opens the product from its photo', async () => {
    const onPress = await renderGroup();
    await fireEvent.press(screen.getByLabelText(saleLabel));
    expect(onPress).toHaveBeenCalledWith(sale);
  });

  it('saves from the heart without opening the product', async () => {
    const onPress = await renderGroup();
    await fireEvent.press(screen.getAllByLabelText('Save to favorites')[0]);
    expect(screen.getByLabelText('Remove from favorites')).toBeTruthy();
    expect(screen.getAllByLabelText('Save to favorites')).toHaveLength(2);
    expect(screen.getByTestId('icon-heart')).toHaveStyle({ backgroundColor: lightColors.primary });
    expect(onPress).not.toHaveBeenCalled();
  });
});

describe('HomeFeedRowSkeleton', () => {
  it('renders', async () => {
    await render(<HomeFeedRowSkeleton type="group" largeSide="right" />, { wrapper: Providers });
    expect(screen.getByTestId('home-row-skeleton')).toBeTruthy();
  });
});
