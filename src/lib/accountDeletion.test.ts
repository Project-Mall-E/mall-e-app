import { changePassword, requestAccountDeletion } from './accountDeletion';
import { supabase } from './supabase';

const mockVerify = jest.fn();
jest.mock('./verifyPassword', () => ({ verifyPassword: (...args: unknown[]) => mockVerify(...args) }));

const invoke = jest.fn();
(supabase as unknown as { functions: { invoke: jest.Mock } }).functions = { invoke };

describe('requestAccountDeletion', () => {
  beforeEach(() => invoke.mockReset());

  it('returns no error when the function succeeds', async () => {
    invoke.mockResolvedValue({ data: { ok: true }, error: null });
    expect(await requestAccountDeletion()).toEqual({ error: null });
    expect(invoke).toHaveBeenCalledWith('delete-account', { method: 'POST' });
  });

  it('shows the message the function sent in its response body', async () => {
    invoke.mockResolvedValue({
      data: null,
      error: {
        message: 'Edge Function returned a non-2xx status code',
        context: { json: async () => ({ error: 'Could not remove your files' }) },
      },
    });
    expect(await requestAccountDeletion()).toEqual({ error: 'Could not remove your files' });
  });

  it('falls back to the error message when the body is not JSON', async () => {
    invoke.mockResolvedValue({
      data: null,
      error: { message: 'Relay error', context: { json: async () => { throw new Error('bad'); } } },
    });
    expect(await requestAccountDeletion()).toEqual({ error: 'Relay error' });
  });

  it('returns the thrown message when invoke rejects', async () => {
    invoke.mockRejectedValue(new Error('Network request failed'));
    expect(await requestAccountDeletion()).toEqual({ error: 'Network request failed' });
  });
});

describe('with a password to prove', () => {
  const proof = { email: 'shopper@example.test', password: 'old-password-9' };
  const auth = supabase.auth as unknown as { updateUser: jest.Mock; signOut: jest.Mock };

  beforeEach(() => {
    invoke.mockReset().mockResolvedValue({ error: null });
    mockVerify.mockReset().mockResolvedValue(null);
    auth.updateUser = jest.fn().mockResolvedValue({ error: null });
    auth.signOut = jest.fn().mockResolvedValue({ error: null });
  });

  it('does not call the function when the check fails', async () => {
    mockVerify.mockResolvedValue('Could not check your password. Check your connection and try again.');
    expect(await requestAccountDeletion(proof)).toEqual({
      error: 'Could not check your password. Check your connection and try again.',
    });
    expect(invoke).not.toHaveBeenCalled();
  });

  it('reports a change with no network and keeps the other sessions', async () => {
    auth.updateUser.mockRejectedValue(new Error('Network request failed'));
    expect(await changePassword(proof.email, proof.password, 'new-password-1')).toEqual({
      error: 'Network request failed',
    });
    expect(auth.signOut).not.toHaveBeenCalled();
  });

  it('keeps the change when signing out the others throws', async () => {
    auth.signOut.mockRejectedValue(new Error('offline'));
    expect(await changePassword(proof.email, proof.password, 'new-password-1')).toEqual({
      error: null,
      othersSignedOut: false,
    });
  });
});
