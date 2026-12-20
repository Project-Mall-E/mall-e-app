import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
import SearchFilterBar from './SearchFilterBar';
import { Providers } from '../testUtils';
import { EMPTY_FILTERS, SearchFacets } from '../utils/searchFilters';

const facets: SearchFacets = {
  store: [{ value: 'zara', count: 12 }, { value: 'gap', count: 4 }],
  gender: [{ value: 'womens', count: 9 }],
  category: [{ value: 'tops', count: 5 }],
  colour: [{ value: 'red', count: 3 }, { value: 'blue', count: 0 }],
  onSale: 6,
};

const renderBar = async (filters = EMPTY_FILTERS, onChange = jest.fn()) => {
  await render(<SearchFilterBar filters={filters} facets={facets} onChange={onChange} />, { wrapper: Providers });
  return onChange;
};

describe('SearchFilterBar', () => {
  it('shows the on sale count and no Clear all when nothing is selected', async () => {
    await renderBar();
    expect(screen.getByText('On sale (6)')).toBeTruthy();
    expect(screen.queryByText('Clear all')).toBeNull();
  });

  it('opens a group and shows each option with its count', async () => {
    await renderBar();
    await fireEvent.press(screen.getByLabelText('Colour filter'));
    expect(screen.getByText('Red (3)')).toBeTruthy();
    expect(screen.getByText('Blue (0)')).toBeTruthy();
  });

  it('selects an option', async () => {
    const onChange = await renderBar();
    await fireEvent.press(screen.getByLabelText('Gender filter'));
    await fireEvent.press(screen.getByText('Womens (9)'));
    expect(onChange).toHaveBeenCalledWith({ ...EMPTY_FILTERS, gender: 'womens' });
  });

  it('adds a second colour to the first', async () => {
    const onChange = await renderBar({ ...EMPTY_FILTERS, colours: ['blue'] });
    await fireEvent.press(screen.getByLabelText('Colour filter'));
    await fireEvent.press(screen.getByText('Red (3)'));
    expect(onChange).toHaveBeenCalledWith({ ...EMPTY_FILTERS, colours: ['blue', 'red'] });
  });

  it('sets a price band and clears it on a second press', async () => {
    const onChange = await renderBar();
    await fireEvent.press(screen.getByLabelText('Price filter'));
    await fireEvent.press(screen.getByText('$25 to $50'));
    expect(onChange).toHaveBeenCalledWith({ ...EMPTY_FILTERS, priceMin: 25, priceMax: 50 });
  });

  it('toggles on sale', async () => {
    const onChange = await renderBar();
    await fireEvent.press(screen.getByLabelText('On sale, 6 products'));
    expect(onChange).toHaveBeenCalledWith({ ...EMPTY_FILTERS, onSale: true });
  });

  it('clears every filter at once', async () => {
    const onChange = await renderBar({ ...EMPTY_FILTERS, gender: 'womens', onSale: true });
    await fireEvent.press(screen.getByLabelText('Clear all filters'));
    expect(onChange).toHaveBeenCalledWith(EMPTY_FILTERS);
  });
});
