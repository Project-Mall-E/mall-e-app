import { requestAccountDeletion } from './accountDeletion';
import { supabase } from './supabase';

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
