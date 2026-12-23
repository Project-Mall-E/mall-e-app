// The Home feed keeps only a few screens drawn.
import React from 'react';
import { render, screen } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import HomeFeed from './HomeFeed';
import { HOME_LIST_WINDOW } from './listWindow';
import { Providers, makeProduct } from '../testUtils';

const products = [makeProduct(1), makeProduct(2), makeProduct(3)];

beforeEach(async () => {
  await AsyncStorage.clear();
});

it('passes the small window to the Home list', async () => {
  await render(<HomeFeed products={products} onProductPress={() => {}} listHeaderComponent={<></>} />, {
    wrapper: Providers,
  });
  const [scroll] = screen.container.queryAll(node => node.props.windowSize !== undefined);
  expect(scroll.props.windowSize).toBe(HOME_LIST_WINDOW.windowSize);
});
