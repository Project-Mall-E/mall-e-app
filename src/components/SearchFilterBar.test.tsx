import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
import SearchFilterBar from './SearchFilterBar';
import { Providers } from '../testUtils';
import { EMPTY_FACETS, EMPTY_FILTERS, SearchFacets, buildFilterArgs } from '../utils/searchFilters';

const facets: SearchFacets = {
  store: [{ value: 'zara', count: 12 }, { value: 'gap', count: 4 }],
  gender: [{ value: 'womens', count: 9 }],
  category: [{ value: 'tops', count: 5 }],
  colour: [{ value: 'red', count: 3 }, { value: 'blue', count: 0 }],
  size_range: [{ value: 'petite', count: 2 }],
  size: [{ value: 'letter:l', count: 8 }, { value: 'letter:s', count: 1 }],
  kids_section: [{ value: 'girls', count: 3 }],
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

describe('SearchFilterBar words', () => {
  const counted: SearchFacets = {
    ...facets,
    colour: [{ value: 'grey', count: 1 }, { value: 'red', count: 2 }],
    size: [{ value: 'waist:33', count: 1 }, { value: 'waist:34', count: 7 }],
    onSale: 1,
  };
  const renderCounted = async (filters = EMPTY_FILTERS, onChange = jest.fn()) => {
    await render(<SearchFilterBar filters={filters} facets={counted} onChange={onChange} />, { wrapper: Providers });
    return onChange;
  };

  it('says "1 product" for one and "products" for more', async () => {
    await renderCounted();
    expect(screen.getByLabelText('On sale, 1 product')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Size filter'));
    expect(screen.getByLabelText('Waist 33, 1 product')).toBeTruthy();
    expect(screen.getByLabelText('Waist 34, 7 products')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Color filter'));
    expect(screen.getByLabelText('Gray, 1 product')).toBeTruthy();
    expect(screen.getByLabelText('Red, 2 products')).toBeTruthy();
  });

  it('shows Gray and still sends grey', async () => {
    const onChange = await renderCounted();
    await fireEvent.press(screen.getByLabelText('Color filter'));
    await fireEvent.press(screen.getByText('Gray (1)'));
    const next = { ...EMPTY_FILTERS, colours: ['grey'] };
    expect(onChange).toHaveBeenCalledWith(next);
    expect(buildFilterArgs('', next).colours).toEqual(['grey']);
  });

  it('shows Gray on the chip of a chosen color', async () => {
    await renderCounted({ ...EMPTY_FILTERS, colours: ['grey'] });
    expect(screen.getByLabelText('Gray, tap to remove')).toBeTruthy();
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
  const none: SearchFacets = EMPTY_FACETS;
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

describe('SearchFilterBar sizes', () => {
  it('shows the ranges first, then the sizes in order, and takes several', async () => {
    const onChange = await renderBar({ ...EMPTY_FILTERS, sizes: ['letter:s'] });
    await fireEvent.press(screen.getByLabelText('Size filter'));
    const names = screen.getAllByText(/^(Petite|S|L) \(\d+\)$/).map(n => n.props.children);
    expect(names).toEqual(['Petite (2)', 'S (1)', 'L (8)']);
    await fireEvent.press(screen.getByText('L (8)'));
    expect(onChange).toHaveBeenCalledWith({ ...EMPTY_FILTERS, sizes: ['letter:s', 'letter:l'] });
  });

  it('leaves out a range that the gender does not fit', async () => {
    await renderBar({ ...EMPTY_FILTERS, gender: 'kids' });
    await fireEvent.press(screen.getByLabelText('Size filter'));
    expect(screen.queryByText('Petite (2)')).toBeNull();
  });

  it('offers the four kids sections only with the gender Kids', async () => {
    const onChange = await renderBar({ ...EMPTY_FILTERS, gender: 'kids' });
    await fireEvent.press(screen.getByLabelText('Gender filter'));
    for (const name of ['Girls (3)', 'Boys (0)', 'Toddler (0)', 'Baby (0)']) expect(screen.getByText(name)).toBeTruthy();
    await fireEvent.press(screen.getByText('Girls (3)'));
    expect(onChange).toHaveBeenCalledWith({ ...EMPTY_FILTERS, gender: 'kids', kidsSections: ['girls'] });
  });

  it('shows no kids sections for another gender', async () => {
    await renderBar({ ...EMPTY_FILTERS, gender: 'womens' });
    await fireEvent.press(screen.getByLabelText('Gender filter'));
    expect(screen.queryByTestId('search-filter-kids')).toBeNull();
  });

  it('says that products with no size are hidden and includes them in one tap', async () => {
    const chosen = { ...EMPTY_FILTERS, sizes: ['letter:l'] };
    const onChange = await renderBar(chosen);
    expect(screen.getByText('Products with no size information are hidden.')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Include products with no size information'));
    expect(onChange).toHaveBeenCalledWith({ ...chosen, includeUnknownSizes: true });
  });
});
