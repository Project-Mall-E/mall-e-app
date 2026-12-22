import { tabBarHeight } from './tabBarHeight';

describe('tabBarHeight', () => {
  it('keeps the library default at the normal text size', () => {
    expect(tabBarHeight(1, 24, 'android')).toBeUndefined();
  });

  it('keeps the library default for text smaller than normal', () => {
    expect(tabBarHeight(0.85, 24, 'android')).toBeUndefined();
  });

  it('grows by the extra label height at larger text sizes', () => {
    expect(tabBarHeight(1.5, 24, 'android')).toBe(81);
    expect(tabBarHeight(2, 10, 'android')).toBe(74);
  });

  it('keeps the library default on iOS, where tab labels do not scale', () => {
    expect(tabBarHeight(2, 34, 'ios')).toBeUndefined();
  });
});
