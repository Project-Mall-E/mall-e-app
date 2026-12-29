import {
  cleanSizes,
  genderColumnFor,
  genderForSections,
  knownSections,
  optionLabel,
  readSizePreferences,
  savedSizesFor,
  sectionFields,
  sectionsForGender,
  sizeOptions,
  sizesLabel,
  toggleSize,
  type SizePreferences,
} from './sizeProfile';

const prefs: SizePreferences = {
  womens: { ranges: ['plus'], tops: ['letter:1X'], shoes: ['shoe-women:8.5'] },
  girls: { tops: ['kids:10'] },
};

describe('readSizePreferences', () => {
  it('reads the saved sizes, names this version does not know included', () => {
    const saved = { womens: { tops: ['letter:m'], ranges: ['plus'] }, pets: { coats: ['letter:s'] } };
    expect(readSizePreferences(saved)).toEqual(saved);
  });

  it('leaves out a part with the wrong shape', () => {
    expect(readSizePreferences({ womens: 'letter:m', mens: { tops: 'letter:l', shoes: ['shoe-men:9', 10] } }))
      .toEqual({ mens: { shoes: ['shoe-men:9'] } });
  });

  it('is null for anything that is not an object', () => {
    for (const value of [null, undefined, 'letter:m', 4, ['letter:m']]) expect(readSizePreferences(value)).toBeNull();
  });
});

describe('gender for the search filters', () => {
  it('is null for no section and for two different sections', () => {
    expect(genderForSections([])).toBeNull();
    expect(genderForSections(['womens', 'girls'])).toBeNull();
    expect(genderForSections(['womens', 'mens'])).toBeNull();
  });
  it('is the one section, or kids when every section is for a child', () => {
    expect(genderForSections(['womens'])).toBe('womens');
    expect(genderForSections(['mens'])).toBe('mens');
    expect(genderForSections(['baby'])).toBe('kids');
    expect(genderForSections(['girls', 'boys'])).toBe('kids');
  });
  it('writes the old column only for one section', () => {
    expect(genderColumnFor(['boys'])).toBe('kids');
    expect(genderColumnFor(['mens'])).toBe('mens');
    expect(genderColumnFor(['girls', 'boys'])).toBeNull();
    expect(genderColumnFor([])).toBeNull();
  });
  it('turns a gender choice into sections', () => {
    expect(sectionsForGender('womens')).toEqual(['womens']);
    expect(sectionsForGender('kids')).toEqual(['girls', 'boys', 'toddler', 'baby']);
    expect(sectionsForGender('unisex')).toEqual([]);
    expect(sectionsForGender(null)).toEqual([]);
  });
});

describe('sizes', () => {
  it('keeps only known sections, in a fixed order', () => {
    expect(knownSections(['girls', 'pets', 'womens'])).toEqual(['womens', 'girls']);
    expect(knownSections(null)).toEqual([]);
  });

  it('offers only the fields and systems that fit the section', () => {
    expect(sectionFields('mens')).toEqual(['ranges', 'tops', 'bottoms', 'shoes']);
    expect(sectionFields('toddler')).toEqual(['clothing', 'shoes']);
    expect(sizeOptions('womens', 'shoes', {}).every((v) => v.startsWith('shoe-women:'))).toBe(true);
    expect(sizeOptions('mens', 'bottoms', {})).toContain('waist:32');
    expect(sizeOptions('mens', 'bottoms', {})).not.toContain('numeric:8');
    expect(sizeOptions('baby', 'clothing', {})).toContain('baby:3-6M');
  });

  it('adds the sizes of a chosen size range', () => {
    expect(sizeOptions('womens', 'tops', {})).not.toContain('letter:1X');
    expect(sizeOptions('womens', 'tops', { ranges: ['plus'] })).toContain('letter:1X');
    expect(sizeOptions('womens', 'tops', { ranges: ['petite'] })).toContain('letter:SP');
    expect(sizeOptions('mens', 'tops', { ranges: ['big-tall'] })).toContain('letter:5XL');
  });

  it('keeps a saved value that is no longer offered, so it can be cleared', () => {
    expect(sizeOptions('womens', 'tops', { tops: ['letter:1X'] })).toContain('letter:1X');
  });

  it('adds and removes a value', () => {
    const added = toggleSize(prefs, 'womens', 'tops', 'letter:2X');
    expect(added.womens?.tops).toEqual(['letter:1X', 'letter:2X']);
    expect(toggleSize(added, 'womens', 'tops', 'letter:1X').womens?.tops).toEqual(['letter:2X']);
  });

  it('drops sections that are not chosen and fields with no value', () => {
    expect(cleanSizes(prefs, ['girls'])).toEqual({ girls: { tops: ['kids:10'] } });
    expect(cleanSizes({ womens: { tops: [] } }, ['womens'])).toBeNull();
  });

  it('writes one line for Settings', () => {
    expect(sizesLabel(prefs, ['womens', 'girls'])).toBe("Women's: Plus, 1X, 8.5; Girls: 10");
    expect(sizesLabel(null, ['womens'])).toBe('Not set');
  });

  it('gives a product the saved sizes of its own sections', () => {
    const chosen = ['womens', 'girls'] as const;
    expect(savedSizesFor(prefs, [...chosen], ['Womens'])).toEqual([
      { system: 'letter', value: '1X' },
      { system: 'shoe-women', value: '8.5' },
    ]);
    expect(savedSizesFor(prefs, [...chosen], ['Kids'])).toEqual([{ system: 'kids', value: '10' }]);
    expect(savedSizesFor(prefs, [...chosen], ['Mens'])).toEqual([]);
    expect(savedSizesFor(prefs, [...chosen], [])).toHaveLength(3);
    expect(savedSizesFor(prefs, ['girls'], [])).toEqual([{ system: 'kids', value: '10' }]);
  });
});

describe('labels and garments', () => {
  it('tells a waist from a size with the same number', () => {
    expect(optionLabel('bottoms', 'waist:24')).toBe('Waist 24');
    expect(optionLabel('bottoms', 'numeric:24')).toBe('24');
  });

  it('keeps the sizes of one garment off another', () => {
    const prefs = { womens: { tops: ['letter:M'], bottoms: ['letter:L'] }, baby: { clothing: ['baby:6M'] } };
    const values = (tags: string[]) => savedSizesFor(prefs, ['womens', 'baby'], tags).map((s) => s.value);
    expect(values(['Womens', 'Sweaters'])).toEqual(['M']);
    expect(values(['Womens', 'Jeans'])).toEqual(['L']);
    expect(values(['Womens', 'Shoes'])).toEqual([]);
    expect(values(['Womens'])).toEqual(['M', 'L']);
    expect(values(['Womens', 'constructor'])).toEqual(['M', 'L']);
    expect(values(['Baby', 'Tops'])).toEqual(['6M']);
  });
});
