import { groupStoresByLetter } from './groupStoresByLetter';

const titles = (names: string[]) => groupStoresByLetter(names).map((s) => s.title);
const flat = (names: string[]) => groupStoresByLetter(names).flatMap((s) => s.data.map((d) => d.display));

describe('groupStoresByLetter', () => {
  it('returns nothing for empty input', () => {
    expect(groupStoresByLetter([])).toEqual([]);
  });

  it('sorts by the display name, not the raw name', () => {
    // Raw "AmericanEagle" is one word; the shown name comes from formatStoreName.
    expect(flat(['zara', 'american-eagle', 'Banana Republic'])).toEqual([
      'American Eagle',
      'Banana Republic',
      'Zara',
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
