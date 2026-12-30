import { uploadProfileAvatar } from './profileAvatar';
import { supabase } from './supabase';

jest.mock('expo-file-system', () => ({
  File: class {
    arrayBuffer = () => Promise.resolve(new ArrayBuffer(4));
  },
}));

const upload = jest.fn();
const select = jest.fn();

beforeEach(() => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  upload.mockReset().mockResolvedValue({ error: null });
  select.mockReset().mockResolvedValue({ data: [{ id: 'u1' }], error: null, status: 200 });
  (supabase as unknown as { storage: unknown }).storage = {
    from: () => ({ upload, getPublicUrl: () => ({ data: { publicUrl: 'https://cdn.example.test/u1/avatar' } }) }),
  };
  (supabase.from as jest.Mock).mockReturnValue({ update: () => ({ eq: () => ({ select }) }) });
});
afterEach(() => jest.restoreAllMocks());

const run = () => uploadProfileAvatar('u1', 'file:///photo.jpg', 'image/jpeg');

describe('uploadProfileAvatar', () => {
  it('returns the new address when the photo and the profile are saved', async () => {
    expect(await run()).toEqual({ ok: true, publicUrl: expect.stringContaining('/u1/avatar?v=') });
  });

  it('fails when the save changed no profile row', async () => {
    select.mockResolvedValue({ data: [], error: null, status: 200 });
    expect(await run()).toEqual({ ok: false, message: 'Could not find your profile to update. Try again later.' });
  });

  it('shows no database text when the profile save fails', async () => {
    select.mockResolvedValue({ data: null, error: { code: '42501', message: 'permission denied for table' }, status: 403 });
    expect(await run()).toEqual({ ok: false, message: 'Could not save. Try again later.' });
  });

  it.each([
    [{ name: 'StorageUnknownError', message: 'Network request failed' }, 'Could not save. Check your connection and try again.'],
    [{ name: 'StorageApiError', statusCode: '413', message: 'exceeded' }, 'That photo is too large. Try a smaller one.'],
    [{ name: 'StorageApiError', statusCode: '415', message: 'mime' }, 'That kind of file cannot be used. Try another photo.'],
    [{ name: 'StorageApiError', statusCode: '403', message: 'row-level security' }, 'Could not save. Try again later.'],
  ])('says why the upload failed: %o', async (error, message) => {
    upload.mockResolvedValue({ error });
    expect(await run()).toEqual({ ok: false, message });
    expect(select).not.toHaveBeenCalled();
  });
});
