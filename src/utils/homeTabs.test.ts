import { tabFilters, searchPlaceholder } from './homeTabs';
import { EMPTY_FILTERS } from './searchFilters';

const profile = {
  ...EMPTY_FILTERS,
  stores: ['AmericanEagle', 'Abercrombie'],
  gender: 'womens',
  category: 'jeans',
  priceMin: 10,
  priceMax: 90,
};
const shared = { gender: 'womens', category: 'jeans', priceMin: 10, priceMax: 90 };

describe('tabFilters', () => {
  it('searches all stores for New in', () => {
    expect(tabFilters('new', profile)).toEqual({ ...EMPTY_FILTERS, ...shared });
  });
  it('keeps the followed stores for Your shops', () => {
    expect(tabFilters('shops', profile)).toEqual(profile);
  });
  it('searches sale products from all stores for On sale', () => {
    expect(tabFilters('sale', profile)).toEqual({ ...EMPTY_FILTERS, ...shared, onSale: true });
  });
});

describe('searchPlaceholder', () => {
  it('names the scope of the tab', () => {
    expect(searchPlaceholder('shops')).toBe('Search your shops');
    expect(searchPlaceholder('new')).toBe('Search all stores');
    expect(searchPlaceholder('sale')).toBe('Search all stores');
  });
});
