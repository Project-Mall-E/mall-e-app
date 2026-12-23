// Counts which product tiles draw again after a tap.
import React, { Profiler } from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import HomeFeedTile from './HomeFeedTile';
import ProductCard from './ProductCard';
import StoreFollowButton from './StoreFollowButton';
import { Providers, makeProduct } from '../testUtils';

const COUNT = 60;
const products = Array.from({ length: COUNT }, (_, i) => makeProduct(i + 1));
const onPress = () => {};

const drawn: string[] = [];
const onRender = (id: string) => void drawn.push(id);

beforeEach(async () => {
  await AsyncStorage.clear();
});

const mount = async (tile: (i: number) => React.ReactElement) => {
  await render(
    <>
      {products.map((p, i) => (
        <Profiler key={p.item_link} id={String(i)} onRender={onRender}>
          {tile(i)}
        </Profiler>
      ))}
      <StoreFollowButton store="Zara" color="#000" />
    </>,
    { wrapper: Providers }
  );
  await act(async () => {});
  drawn.length = 0;
};

describe.each([
  ['HomeFeedTile', (i: number) => (
    <HomeFeedTile product={products[i]} variant="small" width={100} height={120} onPress={onPress} />
  )],
  ['ProductCard', (i: number) => <ProductCard product={products[i]} onPress={onPress} />],
])('%s', (_name, tile) => {
  it('draws only the tapped product again on save and on remove', async () => {
    await mount(tile);
    await fireEvent.press(screen.getAllByRole('button', { name: 'Save to favorites' })[7]);
    expect([...new Set(drawn)]).toEqual(['7']);

    drawn.length = 0;
    await fireEvent.press(screen.getByRole('button', { name: 'Remove from favorites' }));
    expect([...new Set(drawn)]).toEqual(['7']);
  });

  it('draws no product again on follow and unfollow', async () => {
    await mount(tile);
    await fireEvent.press(screen.getByRole('button', { name: 'Follow Zara' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Unfollow Zara' }));
    expect(drawn).toEqual([]);
  });
});
