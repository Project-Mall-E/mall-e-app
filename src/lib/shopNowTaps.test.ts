/**
 * The count must not say who the user is, so this looks at the request that really leaves.
 */
describe('the "Shop now" count request', () => {
  // Changed in place: the app's modules hold this same object.
  const env = process.env as Record<string, string | undefined>;
  afterAll(() => {
    delete env.EXPO_PUBLIC_SUPABASE_URL;
    delete env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  });

  it('sends the product link and the publishable key, and not the token of a signed-in user', async () => {
    env.EXPO_PUBLIC_SUPABASE_URL = 'https://db.example.test';
    env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'publishable-key';
    const sent = jest.fn(async (_url: string, _init: RequestInit) => new Response(null, { status: 204 }));
    // The real library with the network replaced, so that it builds the headers itself.
    jest.doMock('@supabase/supabase-js', () => {
      const library = jest.requireActual('@supabase/supabase-js');
      return {
        ...library,
        createClient: (url: string, key: string, options: object) =>
          library.createClient(url, key, { ...options, global: { fetch: sent } }),
      };
    });
    // The shared test setup replaces the client, so load the real one now that it has a URL.
    jest.doMock('./supabase', () => jest.requireActual('./supabase'));
    jest.resetModules();

    const { countShopNowTap } = require('./shopNowTaps') as typeof import('./shopNowTaps');
    // A signed-in user, whose token the app's usual client would send.
    const { supabase } = require('./supabase') as typeof import('./supabase');
    jest.spyOn(supabase.auth, 'getSession').mockResolvedValue({
      data: { session: { access_token: 'user-token' } },
      error: null,
    } as never);

    await countShopNowTap('https://store.example.test/item/7');

    expect(sent).toHaveBeenCalledTimes(1);
    const [url, init] = sent.mock.calls[0];
    expect(String(url)).toBe('https://db.example.test/rest/v1/rpc/count_shop_now_tap');
    expect(JSON.parse(init.body as string)).toEqual({ item_link: 'https://store.example.test/item/7' });
    const headers = new Headers(init.headers);
    expect(headers.get('apikey')).toBe('publishable-key');
    expect(headers.get('authorization')).toBe('Bearer publishable-key');
  });
});
