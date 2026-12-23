// Both long product lists keep only a few screens drawn.
import React from 'react';
import { render, screen } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import HomeFeed from './HomeFeed';
import ProductGrid from './ProductGrid';
import { LIST_WINDOW } from './listWindow';
import { Providers, makeProduct } from '../testUtils';

const products = [makeProduct(1), makeProduct(2), makeProduct(3)];
const onPress = () => {};

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe.each([
  ['HomeFeed', <HomeFeed key="home" products={products} onProductPress={onPress} listHeaderComponent={<></>} />],
  ['ProductGrid', <ProductGrid key="grid" products={products} onProductPress={onPress} />],
])('%s', (_name, list) => {
  it('passes the small window to its list', async () => {
    await render(list, { wrapper: Providers });
    const [scroll] = screen.container.queryAll(node => node.props.windowSize !== undefined);
    expect(scroll.props.windowSize).toBe(LIST_WINDOW.windowSize);
    expect(scroll.props.maxToRenderPerBatch).toBe(LIST_WINDOW.maxToRenderPerBatch);
  });
});
