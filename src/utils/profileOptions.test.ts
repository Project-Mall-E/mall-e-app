import { priceLabel, categoriesLabel, profileRowValues, genderLabel } from './profileOptions';

describe('profileOptions', () => {
  it('labels prices', () => {
    expect(priceLabel(null, null)).toBe('Any price');
    expect(priceLabel(25, 50)).toBe('$25 to $50');
    expect(priceLabel(100, null)).toBe('$100 and up');
    expect(priceLabel(null, 40)).toBe('Under $40');
    expect(priceLabel(10, 30)).toBe('$10 to $30');
  });
  it('labels categories and genders', () => {
    expect(categoriesLabel([])).toBe('All categories');
    expect(categoriesLabel(['t-shirts', 'outerwear'])).toBe('T shirts, Outerwear');
    expect(categoriesLabel(['a', 'b', 'c'])).toBe('3 categories');
    expect(genderLabel('womens')).toBe("Women's");
  });
  it('shows Not set until onboarded', () => {
    const v = { genderPreference: 'mens', shoppingFor: [], sizePreferences: null, categoryPreferences: ['a'], priceMin: 1, priceMax: 2 };
    expect(profileRowValues(v, false)).toEqual({ shoppingFor: 'Not set', sizes: 'Not set', categories: 'Not set', price: 'Not set' });
    expect(profileRowValues(v, true).shoppingFor).toBe("Men's");
  });
});
