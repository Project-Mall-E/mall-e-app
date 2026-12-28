import { isYourSize, sizeRangeLabels, sortSizes } from './sizes';
import { normalizeSizes } from './normalizeProduct';

const of = (system: string | null, pairs: [string, string | null][]) =>
  pairs.map(([label, value]) => ({ label, system, value, in_stock: true }));
const same = (values: string[]) => values.map((v): [string, string] => [v, v]);

describe('sortSizes', () => {
  it.each([
    ['letter', ['XXSP', 'XXS', 'XS', 'S', 'M', 'L', 'LT', 'XL', 'XXL', '3XL', '1X', '2X']],
    ['numeric', ['00', '0', '2', '10', '14', '14W', '16W']],
    ['waist', ['28', '28x32', '30x30', '30x32', '32']],
    ['shoe-women', ['5', '7.5', '8', '10']],
    ['shoe-men', ['7', '9.5', '13']],
    ['shoe-kids', ['10C', '13C', '1Y', '3Y']],
    ['kids', ['4', '6', '12']],
    ['toddler', ['2T', '3T', '5T']],
    ['baby', ['NB', '0-3M', '3-6M', '12M']],
  ])('puts %s sizes in order', (system, values) => {
    const shuffled = [...values].reverse();
    expect(sortSizes(of(system, same(shuffled))).map(s => s.label)).toEqual(values);
  });

  it('keeps the store labels, places joined letters and leaves unknown labels last', () => {
    const sizes = [
      ...of(null, [['Fits small', null], ['M/L', null], ['6W', null], ['XS/S', null]]),
      ...of('letter', [['Large', 'L'], ['Custom', 'Custom'], ['Small', 'S']]),
      ...of('numeric', [['4', '4']]),
    ];
    expect(sortSizes(sizes).map(s => s.label)).toEqual(['XS/S', 'Small', 'M/L', 'Large', '4', 'Fits small', '6W', 'Custom']);
  });
});

describe('isYourSize', () => {
  it('needs the same system and value', () => {
    const [shoe] = of('shoe-men', [['9', '9']]);
    expect(isYourSize(shoe, [{ system: 'shoe-men', value: '9' }])).toBe(true);
    expect(isYourSize(shoe, [{ system: 'shoe-women', value: '9' }])).toBe(false);
    expect(isYourSize(shoe, [])).toBe(false);
  });
});

it('labels the size ranges', () => {
  expect(sizeRangeLabels(['standard', 'plus', 'petite', 'tall', 'big-tall', 'maternity', 'new', 'constructor']))
    .toEqual(['Standard', 'Plus', 'Petite', 'Tall', 'Big & tall', 'Maternity']);
});

it('reads the sizes column', () => {
  expect(normalizeSizes([
    { label: ' M ', system: 'letter', value: 'M', in_stock: false },
    { label: 'Odd', system: null, value: null },
    { label: '' },
    null,
  ])).toEqual([
    { label: 'M', system: 'letter', value: 'M', in_stock: false },
    { label: 'Odd', system: null, value: null, in_stock: null },
  ]);
  expect(normalizeSizes(undefined)).toEqual([]);
});
