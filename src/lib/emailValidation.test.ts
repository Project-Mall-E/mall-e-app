import { validateEmail } from './emailValidation';

describe('validateEmail', () => {
  it('rejects empty input', () => {
    expect(validateEmail('  ')).toMatch(/enter your email/);
  });
  it.each(['plain', 'a@b', 'a@@b.com', 'a b@c.com', 'a@b..com', '@c.com', '.a@b.com', 'a.@b.com', 'a@-b.com', 'a@b-.com'])('rejects malformed %s', (e) => {
    expect(validateEmail(e)).toMatch(/valid email/);
  });
  it('suggests a fix for a typo domain', () => {
    expect(validateEmail('Sam@gmial.com')).toBe('Did you mean sam@gmail.com? Check your email address.');
    expect(validateEmail('lee@yahoo.con')).toMatch(/lee@yahoo\.com/);
  });
  it.each(['a@example.com', 'a@mail.test', 'a@foo.invalid'])('rejects non-deliverable %s', (e) => {
    expect(validateEmail(e)).toMatch(/real email/);
  });
  it('accepts valid addresses', () => {
    expect(validateEmail('first.last+tag@sub.example.co.uk')).toBeNull();
    expect(validateEmail(' user@gmail.com ')).toBeNull();
    // cspell:disable-next-line
    expect(validateEmail('user@xn--e1afmkfd.xn--p1ai')).toBeNull();
  });
});
