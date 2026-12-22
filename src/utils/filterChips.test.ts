import { filterChips, describeFilters } from './filterChips';
import { EMPTY_FILTERS } from './searchFilters';

describe('filterChips', () => {
  it('has no chips for empty filters', () => {
    expect(filterChips(EMPTY_FILTERS)).toEqual([]);
  });

  it('labels gender and the number of shops', () => {
    const f = { ...EMPTY_FILTERS, gender: 'mens', stores: ['a', 'b', 'c'] };
    expect(filterChips(f).map(c => c.label)).toEqual(["Men's", '3 shops']);
    expect(describeFilters(f)).toBe("Men's, 3 shops");
  });

  it('counts several colors', () => {
    expect(filterChips({ ...EMPTY_FILTERS, colours: ['red', 'blue'] })[0].label).toBe('2 colors');
  });

  it('labels one store by its name', () => {
    expect(filterChips({ ...EMPTY_FILTERS, stores: ['zara'] })[0].label).toBe('Zara');
  });

  it('labels a price band and a custom range', () => {
    expect(filterChips({ ...EMPTY_FILTERS, priceMin: 25, priceMax: 50 })[0].label).toBe('$25 to $50');
    expect(filterChips({ ...EMPTY_FILTERS, priceMin: 10, priceMax: 90 })[0].label).toBe('$10 to $90');
    expect(filterChips({ ...EMPTY_FILTERS, priceMax: 60 })[0].label).toBe('Under $60');
  });

  it('removing a chip clears only that filter', () => {
    const f = { ...EMPTY_FILTERS, gender: 'womens', stores: ['a'], category: 'tops' };
    const chips = filterChips(f);
    expect(chips[0].label).toBe("Women's");
    expect(chips[0].without(f)).toEqual({ ...f, gender: null });
    expect(chips.find(c => c.key === 'category')!.without(f)).toEqual({ ...f, category: null });
  });
});
