import { validateNewPassword } from './passwordValidation';

describe('validateNewPassword', () => {
  it('rejects a short password', () => {
    expect(validateNewPassword('abc', 'abc')).toMatch(/at least 8/);
  });
  it('rejects a mismatch', () => {
    expect(validateNewPassword('valid-password-1', 'valid-password-2')).toMatch(/do not match/);
  });
  it('accepts a valid pair', () => {
    expect(validateNewPassword('valid-password-1', 'valid-password-1')).toBeNull();
  });
});
