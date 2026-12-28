import { cursorAfter, fetchStoreBatch, firstPage } from '../lib/storeFeed';
import { supabase } from '../lib/supabase';
import { buildFilterArgs, countActiveFilters, EMPTY_FILTERS, hasActiveFilters, parseFacets } from './searchFilters';
import { describeSizes, filterChips } from './filterChips';
import { fitSizeFilters, sizeOptionLabel, sizeOptionsFor, sizeSystems, withoutSizes } from './sizeFilters';

const filters = (over: Partial<typeof EMPTY_FILTERS> = {}) => ({ ...EMPTY_FILTERS, ...over });

describe('sizeSystems', () => {
  it.each([
    ['womens', null, [], ['letter', 'numeric', 'waist', 'one-size']],
    ['womens', 'shoes', [], ['shoe-women']],
    ['mens', 'shoes', [], ['shoe-men']],
    ['kids', 'shoes', ['girls'], ['shoe-kids']],
    [null, 'shoes', [], ['shoe-women', 'shoe-men', 'shoe-kids']],
    ['mens', 'tops', [], ['letter', 'numeric', 'one-size']],
    ['womens', 'accessories', [], ['one-size']],
    ['kids', null, ['toddler'], ['toddler', 'one-size']],
    ['kids', null, ['girls', 'baby'], ['kids', 'letter', 'baby', 'one-size']],
    ['kids', null, [], ['kids', 'letter', 'toddler', 'baby', 'one-size']],
  ])('%s, %s, %j', (gender, category, kidsSections, expected) => {
    expect(sizeSystems({ gender, category, kidsSections })).toEqual(expected);
  });
});

describe('fitSizeFilters', () => {
  const chosen = filters({
    gender: 'womens',
    sizes: ['letter:m', 'shoe-women:8'],
    sizeRanges: ['petite', 'tall'],
    includeUnknownSizes: true,
  });

  it('drops what no longer fits after a change of gender', () => {
    expect(fitSizeFilters({ ...chosen, gender: 'mens' })).toEqual(
      filters({ gender: 'mens', sizes: ['letter:m'], sizeRanges: ['tall'], includeUnknownSizes: true })
    );
  });

  it('keeps shoe sizes only with the Shoes category', () => {
    expect(fitSizeFilters({ ...chosen, category: 'shoes' }).sizes).toEqual(['shoe-women:8']);
  });

  it('drops the kids sections without the gender Kids, and the include choice without a size', () => {
    const next = fitSizeFilters(
      filters({ gender: 'womens', kidsSections: ['girls'], sizes: ['kids:8'], includeUnknownSizes: true })
    );
    expect(next).toEqual(filters({ gender: 'womens' }));
  });
});

describe('size arguments', () => {
  it('adds nothing when no size or section is chosen', () => {
    expect(Object.keys(buildFilterArgs('', filters({ gender: 'mens', includeUnknownSizes: true })))).toEqual([
      'q', 'stores', 'gender', 'category', 'colours', 'price_min', 'price_max', 'only_on_sale',
    ]);
  });

  it('asks only for known sizes of the chosen gender', () => {
    const args = buildFilterArgs('', filters({ gender: 'womens', sizes: ['letter:m'], sizeRanges: ['plus'] }));
    expect(args).toMatchObject({ sizes: [{ section: 'womens', sizes: ['letter:m'] }], size_ranges: ['plus'] });
    expect(args).not.toHaveProperty('match_mode');
  });

  it('prefers known sizes once products with no data are included', () => {
    const args = buildFilterArgs('', filters({ sizes: ['letter:l'], includeUnknownSizes: true }));
    expect(args).toMatchObject({ sizes: [{ sizes: ['letter:l'] }], match_mode: 'prefer' });
  });

  it('sends the kids sections in place of the gender', () => {
    const args = buildFilterArgs('', filters({ gender: 'kids', kidsSections: ['boys', 'girls'], sizes: ['kids:8'] }));
    expect(args).toMatchObject({
      gender: null,
      kids_sections: ['boys', 'girls'],
      sizes: [{ section: 'boys', sizes: ['kids:8'] }, { section: 'girls', sizes: ['kids:8'] }],
    });
  });

  it('uses the section "kids" when none is chosen', () => {
    const args = buildFilterArgs('', filters({ gender: 'kids', sizes: ['kids:10'] }));
    expect(args).toMatchObject({ gender: 'kids', sizes: [{ section: 'kids', sizes: ['kids:10'] }] });
  });
});

describe('size options', () => {
  it('orders sizes by value, keeps a chosen size with 0 and leaves out other systems', () => {
    const counted = [
      { value: 'letter:l', count: 30 },
      { value: 'shoe-women:8', count: 99 },
      { value: 'letter:xs', count: 5 },
      { value: 'numeric:14w', count: 2 },
      { value: 'numeric:2', count: 7 },
      { value: 'letter:s', count: 50 },
    ];
    expect(sizeOptionsFor(filters({ gender: 'womens', sizes: ['letter:m'] }), counted)).toEqual([
      { value: 'letter:xs', count: 5 },
      { value: 'letter:s', count: 50 },
      { value: 'letter:m', count: 0 },
      { value: 'letter:l', count: 30 },
      { value: 'numeric:2', count: 7 },
      { value: 'numeric:14w', count: 2 },
    ]);
  });

  it('names the gender of a shoe size only when the list mixes them', () => {
    expect(sizeOptionLabel('shoe-women:8', ['shoe-women:8', 'shoe-women:9'])).toBe('8');
    expect(sizeOptionLabel('shoe-women:8', ['shoe-women:8', 'shoe-men:9'])).toBe("Women's 8");
    expect(sizeOptionLabel('waist:32x34', [])).toBe('Waist 32x34');
  });

  it('reads the size counts', () => {
    const facets = parseFacets([
      { facet: 'size', value: 'letter:m', n: 4 },
      { facet: 'size_range', value: 'plus', n: 3 },
      { facet: 'kids_section', value: 'girls', n: 2 },
    ]);
    expect([facets.size, facets.size_range, facets.kids_section]).toEqual([
      [{ value: 'letter:m', count: 4 }], [{ value: 'plus', count: 3 }], [{ value: 'girls', count: 2 }],
    ]);
  });
});

describe('size chips and counts', () => {
  const chosen = filters({ gender: 'kids', kidsSections: ['girls'], sizes: ['kids:8', 'letter:m'], sizeRanges: ['plus'] });

  it('has one chip for each choice and removes only that one', () => {
    const chips = filterChips(chosen);
    expect(chips.map(c => c.label)).toEqual(['Kids', 'Girls', 'Plus', 'Kids size 8', 'Size M']);
    expect(chips[3].without(chosen).sizes).toEqual(['letter:m']);
  });

  it('counts every choice and can remove only the sizes', () => {
    expect(countActiveFilters(chosen)).toBe(5);
    expect(hasActiveFilters(filters({ sizes: ['letter:m'] }))).toBe(true);
    expect(withoutSizes(chosen)).toEqual(filters({ gender: 'kids', kidsSections: ['girls'] }));
  });

  it('names the sizes in a message', () => {
    expect(describeSizes(chosen)).toBe('Plus sizes, Kids size 8, size M');
  });
});

describe('paging with products that have no size information', () => {
  const rows = [
    { id: 11, store: 'Zara', pool_floor: 4, match_level: 0 },
    { id: 12, store: 'Zara', pool_floor: 5, match_level: 1 },
  ];
  const nextCursors = async (includeUnknownSizes: boolean) => {
    (supabase.rpc as jest.Mock).mockResolvedValue({ data: rows, error: null });
    const { q: _q, stores: _stores, ...args } = buildFilterArgs('', filters({ sizes: ['letter:m'], includeUnknownSizes }));
    return (await fetchStoreBatch(firstPage([]), args, 2)).next?.cursors;
  };

  it('sends the match level of the last row in each store cursor', async () => {
    expect(await nextCursors(true)).toEqual({ Zara: { id: 12, floor: 5, match: 1 } });
  });

  it('leaves the cursor as before when only known sizes show', async () => {
    expect(await nextCursors(false)).toEqual({ Zara: { id: 12, floor: 5 } });
  });

  it('keeps the match level of the last search row', () => {
    expect(cursorAfter([{ id: 9, rank: 0.5, match_level: 1 } as never])).toEqual({ id: 9, rank: 0.5, match: 1 });
  });
});
