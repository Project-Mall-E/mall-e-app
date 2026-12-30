import { createProfileStore, profileFailureText, type ProfileFailureKind } from './profileStore';

function client(result: unknown) {
  const select = jest.fn(() => (result instanceof Error ? Promise.reject(result) : Promise.resolve(result)));
  const eq = jest.fn(() => ({ select }));
  const update = jest.fn(() => ({ eq }));
  const from = jest.fn(() => ({ update }));
  return { store: createProfileStore({ from } as never), from, update, eq };
}

beforeEach(() => jest.spyOn(console, 'error').mockImplementation(() => {}));
afterEach(() => jest.restoreAllMocks());

describe('profileStore.save', () => {
  it('writes only the given columns to the own row and returns null', async () => {
    const { store, from, update, eq } = client({ data: [{ id: 'u1' }], error: null, status: 200 });
    expect(await store.save('u1', { first_name: 'Sam' })).toBeNull();
    expect(from).toHaveBeenCalledWith('profiles');
    expect(update).toHaveBeenCalledWith({ first_name: 'Sam', updated_at: expect.any(String) });
    expect(eq).toHaveBeenCalledWith('id', 'u1');
  });

  it.each<[string, unknown, ProfileFailureKind]>([
    ['no answer from the server', { data: null, error: { code: '', message: 'TypeError: Network request failed' }, status: 0 }, 'offline'],
    ['a taken username', { data: null, error: { code: '23505', message: 'duplicate key' }, status: 409 }, 'usernameTaken'],
    ['no changed row', { data: [], error: null, status: 200 }, 'noProfile'],
    ['a refusal by the database', { data: null, error: { code: '23514', message: 'violates check' }, status: 400 }, 'unknown'],
    ['a gateway page without a code', { data: null, error: { message: '<html>Bad gateway</html>' }, status: 502 }, 'unknown'],
    ['a thrown error', new Error('boom'), 'unknown'],
  ])('reports %s', async (_name, result, kind) => {
    expect(await client(result).store.save('u1', {})).toEqual({ kind });
  });

  it('has its own text for each cause', () => {
    const kinds: ProfileFailureKind[] = ['offline', 'usernameTaken', 'noProfile', 'unknown'];
    expect(new Set(kinds.map((kind) => profileFailureText({ kind }))).size).toBe(kinds.length);
  });
});
