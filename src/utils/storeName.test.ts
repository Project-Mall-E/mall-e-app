import { formatStoreName } from './storeName';

describe('formatStoreName', () => {
  it('keeps a name that is already readable', () => {
    expect(formatStoreName('Abercrombie')).toBe('Abercrombie');
    expect(formatStoreName('Black & White')).toBe('Black & White');
  });

  it('adds the spaces to known joined names', () => {
    expect(formatStoreName('AmericanEagle')).toBe('American Eagle');
    expect(formatStoreName('AloYoga')).toBe('Alo Yoga');
    expect(formatStoreName('BrandyMelville')).toBe('Brandy Melville');
    expect(formatStoreName('PrincessPolly')).toBe('Princess Polly');
    expect(formatStoreName('PRINCESSPOLLY')).toBe('Princess Polly');
  });

  it('writes the names that the general rule gets wrong', () => {
    expect(formatStoreName('JCrew')).toBe('J.Crew');
    expect(formatStoreName('OldNavy')).toBe('Old Navy');
    expect(formatStoreName('BananaRepublic')).toBe('Banana Republic');
    expect(formatStoreName('J.Crew')).toBe('J.Crew');
  });

  it('writes the joined shoe store names with spaces', () => {
    expect(formatStoreName('DrMartens')).toBe('Dr. Martens');
    expect(formatStoreName('DRMARTENS')).toBe('Dr. Martens');
    expect(formatStoreName('DolceVita')).toBe('Dolce Vita');
    expect(formatStoreName('DOLCEVITA')).toBe('Dolce Vita');
    expect(formatStoreName('SteveMadden')).toBe('Steve Madden');
    expect(formatStoreName('STEVEMADDEN')).toBe('Steve Madden');
  });

  it('shows the other shoe store names as they are stored', () => {
    expect(formatStoreName('Puma')).toBe('Puma');
    expect(formatStoreName('Birkenstock')).toBe('Birkenstock');
    expect(formatStoreName('On')).toBe('On');
    expect(formatStoreName('Saucony')).toBe('Saucony');
  });

  it.each([
    ['BuckMason', 'Buck Mason'],
    ['KendraScott', 'Kendra Scott'],
    ['MackWeldon', 'Mack Weldon'],
    ['PsychoBunny', 'Psycho Bunny'],
    ['JohnnieO', 'johnnie-O'],
    ['UNTUCKit', 'UNTUCKit'],
  ])('shows %s as "%s"', (stored, shown) => {
    expect(formatStoreName(stored)).toBe(shown);
  });

  it('treats a name that matches an object property as an ordinary name', () => {
    expect(formatStoreName('constructor')).toBe('Constructor');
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
