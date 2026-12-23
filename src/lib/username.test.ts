import { usernameError } from './username';

const HIDDEN = 'Username cannot contain hidden characters or some emoji.';

describe('usernameError', () => {
  it('accepts letters of any script, inner spaces and a plain emoji', () => {
    for (const name of ['sam_shops', 'Zoë 山田', 'sam shops', 'sam😀', '']) {
      expect(usernameError(name)).toBeNull();
    }
  });

  it('counts the length after trimming', () => {
    expect(usernameError(`  ${'a'.repeat(50)}  `)).toBeNull();
    expect(usernameError('b'.repeat(51))).toBe('Username must be 50 characters or less.');
  });

  it.each([
    ['tab', 'a\tb'],
    ['newline', 'c\nd'],
    ['delete', 'e\u007Ff'],
    ['no-break space', 'g\u00A0h'],
    ['soft hyphen', 'i\u00ADj'],
    ['zero width space', 'k\u200Bl'],
    ['right-to-left override', 'm\u202En'],
    ['variation selector', 'o\u2764\uFE0F'],
    ['tag character', 'p\u{E0041}q'],
  ])('refuses a %s', (_label, name) => {
    expect(usernameError(name)).toBe(HIDDEN);
  });
});
