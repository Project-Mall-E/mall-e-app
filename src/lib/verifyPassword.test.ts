import { createClient } from '@supabase/supabase-js';
import { verifyPassword, WRONG_PASSWORD } from './verifyPassword';

const mockSignIn = jest.fn();
const mockOut = jest.fn();
jest.mock('@supabase/supabase-js', () => ({
  createClient: jest.fn(() => ({ auth: { signInWithPassword: mockSignIn, signOut: mockOut } })),
}));

describe('verifyPassword', () => {
  beforeEach(() => {
    mockSignIn.mockReset().mockResolvedValue({ error: null });
    mockOut.mockReset().mockResolvedValue({ error: null });
  });

  it('accepts the right password on a client that saves nothing, then ends that session', async () => {
    expect(await verifyPassword('shopper@example.test', 'old-password-9')).toBeNull();
    expect(mockSignIn).toHaveBeenCalledWith({ email: 'shopper@example.test', password: 'old-password-9' });
    expect(mockOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(jest.mocked(createClient).mock.calls[0][2]?.auth?.persistSession).toBe(false);
  });

  it.each([
    ['a wrong password', { code: 'invalid_credentials', status: 400 }, WRONG_PASSWORD],
    ['too many attempts', { status: 429 }, 'Too many attempts. Wait a few minutes and try again.'],
    ['no network', { name: 'AuthRetryableFetchError', status: 0 }, 'Could not check your password. Check your connection and try again.'],
  ])('reports %s', async (_name, error, message) => {
    mockSignIn.mockResolvedValue({ error });
    expect(await verifyPassword('shopper@example.test', 'x')).toBe(message);
    expect(mockOut).not.toHaveBeenCalled();
  });

  it('reports a thrown request', async () => {
    mockSignIn.mockRejectedValue(new Error('boom'));
    expect(await verifyPassword('shopper@example.test', 'x')).toContain('Could not check');
  });

  it('still accepts the password when ending the check session fails', async () => {
    mockOut.mockRejectedValue(new Error('offline'));
    expect(await verifyPassword('shopper@example.test', 'old-password-9')).toBeNull();
  });
});
