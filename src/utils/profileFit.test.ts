import { profileFit } from './profileFit';
import { fewMatches, FEW_MATCHES } from './fewMatches';
import { buildFilterArgs, EMPTY_FILTERS } from './searchFilters';
import { fitSizeFilters } from './sizeFilters';
import { filterChips } from './filterChips';
import { appendSpread } from '../lib/storeFeed';
import { makeProduct } from '../testUtils';
import type { SizePreferences } from './sizeProfile';

const prefs: SizePreferences = {
  womens: { ranges: ['plus'], tops: ['letter:1x'], bottoms: ['letter:1x', 'numeric:18W'] },
  mens: { ranges: ['big-tall'], shoes: ['shoe-men:11'] },
  toddler: { clothing: ['toddler:3T'] },
};

describe('start filters for each kind of profile', () => {
  it('is nothing with no section', () => {
    expect(profileFit([], null)).toBeNull();
  });

  it('keeps each section with its own sizes, without repeats', () => {
    const fit = profileFit(['womens', 'toddler'], prefs)!;
    expect(fit.sizes).toEqual([
      { section: 'womens', sizes: ['letter:1x', 'numeric:18W'] },
      { section: 'toddler', sizes: ['toddler:3T'] },
    ]);
    expect(fit.gender).toBeNull();
  });

  it('sends ranges only when every section has its own', () => {
    expect(profileFit(['womens', 'mens'], prefs)!.sizeRanges).toEqual(['plus', 'big-tall']);
    expect(profileFit(['womens', 'toddler'], prefs)!.sizeRanges).toEqual([]);
  });

  it('sends the sections as lists that prefer known matches', () => {
    const fit = profileFit(['womens', 'toddler'], null);
    expect(buildFilterArgs('', { ...EMPTY_FILTERS, fit })).toEqual(
      expect.objectContaining({ gender: null, genders: ['womens'], kids_sections: ['toddler'], match_mode: 'prefer' }),
    );
  });

  it('lets picked sizes win over the saved ones, as known matches only', () => {
    const fit = profileFit(['womens'], prefs);
    const args = buildFilterArgs('', { ...EMPTY_FILTERS, gender: 'womens', fit, sizes: ['letter:s'] });
    expect(args.sizes).toEqual([{ section: 'womens', sizes: ['letter:s'] }]);
    expect(args).not.toHaveProperty('size_ranges');
    expect(args).not.toHaveProperty('match_mode');
  });

  it('drops the profile once another gender or a kids section is picked', () => {
    const fit = profileFit(['girls', 'boys'], null);
    const start = { ...EMPTY_FILTERS, gender: 'kids', fit };
    expect(fitSizeFilters({ ...start, category: 'tops' }).fit).toBe(fit);
    expect(fitSizeFilters({ ...start, gender: 'mens' }).fit).toBeNull();
    expect(fitSizeFilters({ ...start, kidsSections: ['girls'] }).fit).toBeNull();
    expect(filterChips(start).map(c => c.label)).toEqual(['Girls, Boys']);
    expect(filterChips(start)[0].without(start)).toEqual(expect.objectContaining({ gender: null, fit: null }));
  });
});

describe('order after the stores are mixed', () => {
  const at = (n: number, store: string, level?: number) => ({
    ...makeProduct(n),
    store,
    ...(level ? { match_level: level } : {}),
  });

  it('keeps every known match before the products with no information', () => {
    const batch = [at(1, 'a'), at(2, 'a', 1), at(3, 'b'), at(4, 'b', 1), at(5, 'c', 1), at(6, 'c')];
    const levels = appendSpread([], batch).map(p => p.match_level ?? 0);
    expect(levels).toEqual([0, 0, 0, 1, 1, 1]);
  });

  it('counts few known matches only while the saved sizes are on', () => {
    const fit = profileFit(['womens'], prefs);
    const filters = { ...EMPTY_FILTERS, gender: 'womens', fit };
    const list = [at(1, 'a'), at(2, 'a', 1)];
    expect(fewMatches(filters, list)).toBe(1);
    expect(fewMatches({ ...filters, fit: { ...fit!, allSizes: true } }, list)).toBeNull();
    expect(fewMatches(EMPTY_FILTERS, list)).toBeNull();
    expect(fewMatches(filters, Array.from({ length: FEW_MATCHES }, (_, i) => at(i, 'a')))).toBeNull();
  });
});
