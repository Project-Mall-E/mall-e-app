// Runs the delete-account Edge Function with stand-ins for Deno and the Supabase client.
type Handler = (req: Request) => Promise<Response>;

const mockGetUser = jest.fn();
const mockSignIn = jest.fn();
const mockProbeSignOut = jest.fn();
const mockList = jest.fn();
const mockRemove = jest.fn();
const mockDeleteUser = jest.fn();

jest.mock(
  'npm:@supabase/supabase-js@2.120.1',
  () => ({
    createClient: (_url: string, key: string) =>
      key === 'service'
        ? { storage: { from: () => ({ list: mockList, remove: mockRemove }) }, auth: { admin: { deleteUser: mockDeleteUser } } }
        : { auth: { getUser: mockGetUser, signInWithPassword: mockSignIn, signOut: mockProbeSignOut } },
  }),
  { virtual: true },
);

let handler: Handler;
beforeAll(() => {
  const env: Record<string, string> = { SUPABASE_URL: 'u', SUPABASE_ANON_KEY: 'anon', SUPABASE_SERVICE_ROLE_KEY: 'service' };
  (globalThis as unknown as { Deno: unknown }).Deno = {
    env: { get: (name: string) => env[name] },
    serve: (h: Handler) => {
      handler = h;
    },
  };
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('../../supabase/functions/delete-account/index');
});

const user = (provider: string) => ({
  data: { user: { id: 'u1', email: 'shopper@example.test', identities: [{ provider }] } },
  error: null,
});

beforeEach(() => {
  jest.clearAllMocks();
  mockGetUser.mockResolvedValue(user('email'));
  mockSignIn.mockResolvedValue({ error: null });
  mockProbeSignOut.mockResolvedValue({ error: null });
  mockList.mockResolvedValue({ data: [], error: null });
  mockRemove.mockResolvedValue({ data: [], error: null });
  mockDeleteUser.mockResolvedValue({ error: null });
});

/** A bucket that lists one level and one page at a time, like Storage. */
function fakeBucket(names: string[]) {
  const stored = new Set(names);
  mockList.mockImplementation(async (folder: string, { limit = 100 }: { limit?: number } = {}) => {
    const entries = new Map<string, { name: string; id: string | null }>();
    for (const path of [...stored].sort()) {
      if (!path.startsWith(`${folder}/`)) continue;
      const [name, ...deeper] = path.slice(folder.length + 1).split('/');
      entries.set(name, { name, id: deeper.length ? null : `id-${path}` });
    }
    return { data: [...entries.values()].slice(0, limit), error: null };
  });
  mockRemove.mockImplementation(async (paths: string[]) => ({
    data: paths.filter((path) => stored.delete(path)),
    error: null,
  }));
  return stored;
}

// The handler only reads these parts of a request.
const call = async (body?: unknown) => {
  const response = await handler({
    method: 'POST',
    headers: { get: () => 'Bearer token' },
    json: async () => {
      if (body === undefined) throw new Error('no body');
      return body;
    },
  } as unknown as Request);
  return response.status;
};

describe('delete-account function', () => {
  it.each([[undefined], [{}], [{ current_password: '' }], [{ current_password: 5 }]])(
    'refuses %p and deletes nothing',
    async (body) => {
      expect(await call(body)).toBe(400);
      expect(mockList).not.toHaveBeenCalled();
      expect(mockDeleteUser).not.toHaveBeenCalled();
    },
  );

  it.each([
    [{ code: 'invalid_credentials', status: 400 }, 403],
    [{ status: 429 }, 429],
    [{ status: 500 }, 500],
  ])('refuses on the sign-in error %p', async (error, status) => {
    mockSignIn.mockResolvedValue({ error });
    expect(await call({ current_password: 'wrong-password-7' })).toBe(status);
    expect(mockList).not.toHaveBeenCalled();
    expect(mockDeleteUser).not.toHaveBeenCalled();
  });

  it('takes the email from the token, not from the request', async () => {
    expect(await call({ current_password: 'old-password-9', email: 'other@example.test' })).toBe(200);
    expect(mockSignIn).toHaveBeenCalledWith({ email: 'shopper@example.test', password: 'old-password-9' });
    expect(mockDeleteUser).toHaveBeenCalledWith('u1');
  });

  it('needs no password for an account without one', async () => {
    mockGetUser.mockResolvedValue(user('google'));
    expect(await call()).toBe(200);
    expect(mockSignIn).not.toHaveBeenCalled();
    expect(mockDeleteUser).toHaveBeenCalledWith('u1');
  });

  it('removes more than one page of files and every subfolder, and only the caller\'s', async () => {
    const many = Array.from({ length: 250 }, (_, i) => `u1/file-${i}`);
    const stored = fakeBucket([...many, 'u1/avatar', 'u1/sub/a', 'u1/sub/deeper/b', 'u10/avatar', 'u2/avatar']);
    expect(await call({ current_password: 'old-password-9' })).toBe(200);
    expect([...stored].sort()).toEqual(['u10/avatar', 'u2/avatar']);
    expect(mockDeleteUser).toHaveBeenCalledWith('u1');
  });

  it.each([
    ['listing fails', () => mockList.mockResolvedValue({ data: null, error: { message: 'down' } })],
    ['removal fails', () => mockRemove.mockResolvedValue({ data: null, error: { message: 'down' } })],
    ['removal removes nothing', () => mockRemove.mockResolvedValue({ data: [], error: null })],
    [
      'a subfolder cannot be read',
      () =>
        mockList.mockImplementation(async (folder: string) =>
          folder === 'u1'
            ? { data: [{ name: 'sub', id: null }], error: null }
            : { data: null, error: { message: 'down' } },
        ),
    ],
  ])('keeps the account when %s', async (_case, breakStorage) => {
    fakeBucket(['u1/avatar']);
    breakStorage();
    expect(await call({ current_password: 'old-password-9' })).toBe(500);
    expect(mockDeleteUser).not.toHaveBeenCalled();
  });
});
