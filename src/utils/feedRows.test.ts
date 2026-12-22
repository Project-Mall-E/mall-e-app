import { buildFeedRows, FeedRow } from './feedRows';
import { makeProduct } from '../testUtils';

const products = (count: number) => Array.from({ length: count }, (_, i) => makeProduct(i + 1));

const names = (rows: FeedRow[]) =>
  rows.flatMap(row => {
    if (row.type === 'full') return [row.product.item_name];
    if (row.type === 'pair') return row.products.map(p => p.item_name);
    return [row.large, ...row.small].map(p => p.item_name);
  });

const shape = (rows: FeedRow[]) => rows.map(row => (row.type === 'group' ? `group-${row.largeSide}` : row.type));

describe('buildFeedRows', () => {
  it.each([
    [0, []],
    [1, ['full']],
    [2, ['pair']],
    [3, ['group-left']],
    [4, ['group-left', 'full']],
    [5, ['group-left', 'full', 'full']],
    [6, ['group-left', 'full', 'pair']],
    [7, ['group-left', 'full', 'group-right']],
    [8, ['group-left', 'full', 'group-right', 'full']],
    [9, ['group-left', 'full', 'group-right', 'full', 'full']],
  ])('lays out %i products with each one shown once, in order', (count, expected) => {
    const rows = buildFeedRows(products(count));
    expect(shape(rows)).toEqual(expected);
    expect(names(rows)).toEqual(products(count).map(p => p.item_name));
  });

  it('repeats the pattern', () => {
    const cycle = ['group-left', 'full', 'group-right', 'full'];
    expect(shape(buildFeedRows(products(16)))).toEqual([...cycle, ...cycle]);
  });

  it('keeps the rows on screen when a second page arrives', () => {
    const first = buildFeedRows(products(10), false);
    const both = buildFeedRows(products(20), true);
    expect(shape(first)).toEqual(['group-left', 'full', 'group-right', 'full']);
    expect(both.slice(0, first.length)).toEqual(first);
    expect(names(both)).toEqual(products(20).map(p => p.item_name));
  });

  it('holds back an unfinished group only while more products are coming', () => {
    expect(shape(buildFeedRows(products(6), false))).toEqual(['group-left', 'full']);
    expect(shape(buildFeedRows(products(2), false))).toEqual(['pair']);
  });
});
