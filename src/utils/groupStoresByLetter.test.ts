import { groupStoresByLetter, storeMatchesQuery } from './groupStoresByLetter';

const titles = (names: string[]) => groupStoresByLetter(names).map((s) => s.title);
const flat = (names: string[]) => groupStoresByLetter(names).flatMap((s) => s.data.map((d) => d.display));

describe('groupStoresByLetter', () => {
  it('returns nothing for empty input', () => {
    expect(groupStoresByLetter([])).toEqual([]);
  });

  it('sorts by the display name, not the raw name', () => {
    // The raw slug differs from the shown name, which comes from formatStoreName.
    expect(flat(['zara', 'american-eagle', 'Banana Republic'])).toEqual([
      'American Eagle',
      'Banana Republic',
      'Zara',
    ]);
  });

  it('keeps a brand that starts with a small letter under its capital letter', () => {
    const sections = groupStoresByLetter(['KendraScott', 'JohnnieO', 'JCrew']);
    expect(sections.map((s) => s.title)).toEqual(['J', 'K']);
    expect(sections[0].data).toEqual([
      { name: 'JCrew', display: 'J.Crew' },
      { name: 'JohnnieO', display: 'johnnie-O' },
    ]);
  });

  it('ignores case when sorting and grouping', () => {
    const sections = groupStoresByLetter(['nike', 'Adidas', 'amazon']);
    expect(sections.map((s) => s.title)).toEqual(['A', 'N']);
    expect(sections[0].data.map((d) => d.name)).toEqual(['Adidas', 'amazon']);
  });

  it('ignores accents', () => {
    const sections = groupStoresByLetter(['Éclair', 'Eagle', 'Zed']);
    expect(sections.map((s) => s.title)).toEqual(['E', 'Z']);
    expect(sections[0].data.map((d) => d.name)).toEqual(['Eagle', 'Éclair']);
  });

  it('puts digits and symbols under # at the end', () => {
    expect(titles(['Zara', '7 for All', '&Other', 'Adidas'])).toEqual(['A', 'Z', '#']);
  });

  it('keeps names that differ only by case as separate entries', () => {
    const sections = groupStoresByLetter(['Nike', 'nike']);
    expect(sections).toHaveLength(1);
    expect(sections[0].data.map((d) => d.name).sort()).toEqual(['Nike', 'nike']);
  });

  it('drops blank names and duplicates of the same raw name', () => {
    expect(flat(['  ', 'Nike', 'Nike'])).toEqual(['Nike']);
  });
});

describe('storeMatchesQuery', () => {
  it.each([
    ['AmericanEagle', 'american eagle'],
    ['AloYoga', 'aloyoga'],
    ['BrandyMelville', 'Brandy Mel'],
    ['PrincessPolly', 'cess poll'],
    ['american-apparel', 'americanapparel'],
  ])('finds %s with "%s"', (store, query) => {
    expect(storeMatchesQuery(store, query)).toBe(true);
  });

  it('rejects a different name and a query of separators only', () => {
    expect(storeMatchesQuery('AloYoga', 'american')).toBe(false);
    expect(storeMatchesQuery('AloYoga', '-')).toBe(false);
  });
});
