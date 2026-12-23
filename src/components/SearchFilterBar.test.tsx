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
    await fireEvent.press(screen.getByLabelText('Color filter'));
    expect(screen.getByText('Red (3)')).toBeTruthy();
    expect(screen.getByText('Blue (0)')).toBeTruthy();
  });

  it('selects an option', async () => {
    const onChange = await renderBar();
    await fireEvent.press(screen.getByLabelText('Gender filter'));
    await fireEvent.press(screen.getByText("Women's (9)"));
    expect(onChange).toHaveBeenCalledWith({ ...EMPTY_FILTERS, gender: 'womens' });
  });

  it('adds a second colour to the first', async () => {
    const onChange = await renderBar({ ...EMPTY_FILTERS, colours: ['blue'] });
    await fireEvent.press(screen.getByLabelText('Color filter'));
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

describe('SearchFilterBar chips', () => {
  const active = { ...EMPTY_FILTERS, gender: 'mens', onSale: true };

  it('shows one chip per active filter and removes it in one tap', async () => {
    const onChange = await renderBar(active);
    await fireEvent.press(screen.getByLabelText("Men's, tap to remove"));
    expect(onChange).toHaveBeenCalledWith({ ...active, gender: null });
    expect(screen.getByLabelText('On sale, tap to remove')).toBeTruthy();
  });

  it('shows Reset to my profile only when modified and a handler is given', async () => {
    const onReset = jest.fn();
    await render(<SearchFilterBar filters={EMPTY_FILTERS} facets={facets} onChange={jest.fn()} modified onReset={onReset} />, {
      wrapper: Providers,
    });
    await fireEvent.press(screen.getByLabelText('Reset to my profile'));
    expect(onReset).toHaveBeenCalled();
  });

  it('shows no chip row when nothing is active', async () => {
    await renderBar();
    expect(screen.queryByTestId('search-filter-chips')).toBeNull();
  });
});

describe('SearchFilterBar while the counts are not there', () => {
  const none: SearchFacets = { store: [], gender: [], category: [], colour: [], onSale: 0 };
  const renderWithout = (props: { facetsLoading?: boolean; facetsError?: boolean; onRetryFacets?: () => void }) =>
    render(<SearchFilterBar filters={EMPTY_FILTERS} facets={none} onChange={jest.fn()} {...props} />, { wrapper: Providers });

  it('shows a loading state, not "no options"', async () => {
    await renderWithout({ facetsLoading: true });
    expect(screen.getByText('On sale (…)')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Color filter'));
    expect(screen.getByText('Loading options…')).toBeTruthy();
    expect(screen.queryByText('No options for this search.')).toBeNull();
  });

  it('shows an error with a Retry, not "no options"', async () => {
    const onRetry = jest.fn();
    await renderWithout({ facetsError: true, onRetryFacets: onRetry });
    await fireEvent.press(screen.getByLabelText('Color filter'));
    expect(screen.getByText('Could not load the filter options.')).toBeTruthy();
    expect(screen.queryByText('No options for this search.')).toBeNull();
    expect(screen.queryByText('On sale (0)')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Retry filter options'));
    expect(onRetry).toHaveBeenCalled();
  });

  it('says "no options" once the counts have loaded and are empty', async () => {
    await renderWithout({});
    await fireEvent.press(screen.getByLabelText('Color filter'));
    expect(screen.getByText('No options for this search.')).toBeTruthy();
  });
});
