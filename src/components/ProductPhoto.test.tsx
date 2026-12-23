import React from 'react';
import { PixelRatio } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import ProductPhoto from './ProductPhoto';
import { NO_PHOTO } from '../utils/productImage';

const SAVED = 'https://cdn.shopify.com/s/files/a.jpg?v=1';
const NEXT = 'https://cdn.shopify.com/s/files/b.jpg?v=2';
const source = () => screen.getByTestId('photo').props.source;
const fail = () => fireEvent(screen.getByTestId('photo'), 'error', { nativeEvent: { error: 'no' } });

describe('ProductPhoto', () => {
  beforeEach(() => {
    jest.spyOn(PixelRatio, 'getPixelSizeForLayoutSize').mockImplementation(points => points * 2);
  });
  afterEach(() => jest.restoreAllMocks());

  it('loads the resized link, then the saved link, then reports the failure', async () => {
    const onError = jest.fn();
    const view = await render(<ProductPhoto testID="photo" link={SAVED} width={150} onError={onError} />);
    expect(source()).toEqual([{ uri: `${SAVED}&width=400` }]);

    await fail();
    expect(source()).toEqual([{ uri: SAVED }]);
    expect(onError).not.toHaveBeenCalled();

    await fail();
    expect(onError).toHaveBeenCalledTimes(1);

    await view.rerender(<ProductPhoto testID="photo" link={NEXT} width={150} onError={onError} />);
    expect(source()).toEqual([{ uri: `${NEXT}&width=400` }]);
  });

  it('reports the first failure of a link that it cannot resize', async () => {
    const onError = jest.fn();
    await render(<ProductPhoto testID="photo" link="https://store.test/a.jpg" width={150} onError={onError} />);
    await fail();
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('shows the bundled image for no link', async () => {
    await render(<ProductPhoto testID="photo" link="" width={150} />);
    expect(source()).toEqual(expect.arrayContaining([NO_PHOTO]));
  });
});
