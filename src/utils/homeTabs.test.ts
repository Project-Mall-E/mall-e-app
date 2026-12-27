import { onlyFollowedStores, tabFilters, searchPlaceholder } from './homeTabs';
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
  it('keeps the followed stores for New in', () => {
    expect(tabFilters('new', profile)).toEqual(profile);
  });
  it('searches all stores for New in when none is followed', () => {
    expect(tabFilters('new', { ...profile, stores: [] })).toEqual({ ...EMPTY_FILTERS, ...shared });
  });
  it('keeps the followed stores for Your shops', () => {
    expect(tabFilters('shops', profile)).toEqual(profile);
  });
  it('searches sale products from all stores for On sale', () => {
    expect(tabFilters('sale', profile)).toEqual({ ...EMPTY_FILTERS, ...shared, onSale: true });
  });
});

describe('onlyFollowedStores', () => {
  it('is true for some or all of the followed stores', () => {
    expect(onlyFollowedStores(['Gap'], ['Gap', 'Nike'])).toBe(true);
    expect(onlyFollowedStores(['Nike', 'Gap'], ['Gap', 'Nike'])).toBe(true);
  });
  it('is false with no store filter or with a store that is not followed', () => {
    expect(onlyFollowedStores([], ['Gap'])).toBe(false);
    expect(onlyFollowedStores([], [])).toBe(false);
    expect(onlyFollowedStores(['Gap', 'Nike'], ['Gap'])).toBe(false);
  });
});

describe('searchPlaceholder', () => {
  it('names the scope of each tab with and without the followed stores filter', () => {
    expect(searchPlaceholder('new', true)).toBe('Search your shops');
    expect(searchPlaceholder('new', false)).toBe('Search all stores');
    expect(searchPlaceholder('shops', true)).toBe('Search your shops');
    expect(searchPlaceholder('shops', false)).toBe('Search your shops');
    expect(searchPlaceholder('sale', true)).toBe('Search all stores');
    expect(searchPlaceholder('sale', false)).toBe('Search all stores');
  });
});
