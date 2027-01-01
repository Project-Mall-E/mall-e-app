import {
  EMPTY_FILTERS,
  buildFilterArgs,
  countActiveFilters,
  formatFacetValue,
  formatTagLabel,
  hasActiveFilters,
  parseFacets,
  tagSearch,
  withSelected,
} from './searchFilters';

describe('searchFilters', () => {
  it('treats the empty filters as inactive', () => {
    expect(hasActiveFilters(EMPTY_FILTERS)).toBe(false);
    expect(countActiveFilters(EMPTY_FILTERS)).toBe(0);
  });

  it('counts each group and a price range once', () => {
    const f = { ...EMPTY_FILTERS, stores: ['a', 'b'], colours: ['red'], priceMin: 25, priceMax: 50, onSale: true };
    expect(hasActiveFilters(f)).toBe(true);
    expect(countActiveFilters(f)).toBe(5);
  });

  it('builds RPC arguments with null for unset filters', () => {
    expect(buildFilterArgs('red dress', EMPTY_FILTERS)).toEqual({
      q: 'red dress',
      stores: null,
      gender: null,
      category: null,
      colours: null,
      price_min: null,
      price_max: null,
      only_on_sale: null,
    });
    expect(
      buildFilterArgs('', { ...EMPTY_FILTERS, stores: ['zara'], gender: 'womens', category: 'tops', colours: ['red'], priceMin: 10, priceMax: 20, onSale: true })
    ).toEqual({
      q: '',
      stores: ['zara'],
      gender: 'womens',
      category: 'tops',
      colours: ['red'],
      price_min: 10,
      price_max: 20,
      only_on_sale: true,
    });
  });

  it('parses facet rows into groups with numeric counts and skips bad rows', () => {
    const facets = parseFacets([
      { facet: 'store', value: 'zara', n: '12' },
      { facet: 'gender', value: 'womens', n: 7 },
      { facet: 'category', value: 'tops', n: 3 },
      { facet: 'colour', value: 'red', n: 2 },
      { facet: 'on_sale', value: 'true', n: 4 },
      { facet: 'colour', value: 'blue', n: 'x' },
      { facet: 'unknown', value: 'z', n: 1 },
      { facet: 'store', value: '', n: 1 },
    ]);
    expect(facets).toEqual({
      store: [{ value: 'zara', count: 12 }],
      gender: [{ value: 'womens', count: 7 }],
      category: [{ value: 'tops', count: 3 }],
      colour: [{ value: 'red', count: 2 }],
      size_range: [],
      size: [],
      kids_section: [],
      onSale: 4,
    });
    expect(parseFacets(null).onSale).toBe(0);
  });

  it('keeps a selected value that has no count as a zero option', () => {
    expect(withSelected([{ value: 'red', count: 2 }], ['red', 'blue'])).toEqual([
      { value: 'red', count: 2 },
      { value: 'blue', count: 0 },
    ]);
  });

  it('formats facet values as labels', () => {
    expect(formatFacetValue('t-shirts')).toBe('T shirts');
    expect(formatFacetValue('womens')).toBe("Women's");
    expect(formatFacetValue('mens')).toBe("Men's");
    expect(formatFacetValue('grey')).toBe('Gray');
  });

  it('adds the apostrophe to gender tags and leaves other tags as they are', () => {
    expect(formatTagLabel('Womens')).toBe("Women's");
    expect(formatTagLabel('Mens')).toBe("Men's");
    expect(formatTagLabel('T-Shirts')).toBe('T-Shirts');
    expect(formatTagLabel('New Arrivals')).toBe('New Arrivals');
    expect(formatTagLabel('constructor')).toBe('constructor');
  });
});

describe('tagSearch', () => {
  it('maps gender and sale tags to filters', () => {
    expect(tagSearch('Womens')).toEqual({ query: '', filters: { ...EMPTY_FILTERS, gender: 'womens' } });
    expect(tagSearch('MENS')).toEqual({ query: '', filters: { ...EMPTY_FILTERS, gender: 'mens' } });
    expect(tagSearch('Sale')).toEqual({ query: '', filters: { ...EMPTY_FILTERS, onSale: true } });
  });

  it('searches garment tags as text', () => {
    expect(tagSearch('T-Shirts')).toEqual({ query: 't-shirts', filters: EMPTY_FILTERS });
  });

  it('searches the suit and set types as text', () => {
    expect(tagSearch('Suits')).toEqual({ query: 'suits', filters: EMPTY_FILTERS });
    expect(tagSearch('Sets')).toEqual({ query: 'sets', filters: EMPTY_FILTERS });
  });

  it('has nothing for a tag search cannot show', () => {
    for (const tag of ['New Arrivals', 'Trending', 'constructor', '']) expect(tagSearch(tag)).toBeNull();
  });
});
