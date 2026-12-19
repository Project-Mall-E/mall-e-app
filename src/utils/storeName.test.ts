import { formatStoreName } from './storeName';

describe('formatStoreName', () => {
  it('keeps a name that is already readable', () => {
    expect(formatStoreName('AmericanEagle')).toBe('AmericanEagle');
    expect(formatStoreName('Black & White')).toBe('Black & White');
  });

  it('turns an all-capitals slug into a capitalized word', () => {
    expect(formatStoreName('ZARA')).toBe('Zara');
  });

  it('turns separators into spaces and capitalizes each word', () => {
    expect(formatStoreName('american-eagle')).toBe('American Eagle');
    expect(formatStoreName('urban_outfitters')).toBe('Urban Outfitters');
  });

  it('capitalizes a lowercase slug and trims spaces', () => {
    expect(formatStoreName('  zara ')).toBe('Zara');
  });

  it('returns an empty string for empty input', () => {
    expect(formatStoreName('')).toBe('');
  });
});
