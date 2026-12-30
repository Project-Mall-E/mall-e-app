// The secrets of a reset link, with the real Supabase auth client. Only the network is a stand-in.
import { createHash } from 'crypto';
import { GoTrueClient } from '@supabase/auth-js';
import { sendResetEmail } from './passwordReset';
import { AUTH_REDIRECT_URL, setSessionFromUrl } from './authRedirect';
import { sessionStorage } from './sessionStorage';
import { supabase } from './supabase';

// The native modules behind the encrypted storage. Nothing is really encrypted here.
jest.mock('expo-crypto', () => {
  const key = { encoded: async () => 'key' };
  return {
    AESEncryptionKey: { generate: async () => key, import: async () => key },
    AESSealedData: { fromCombined: (bytes: Uint8Array) => bytes },
    aesEncryptAsync: async (plain: Uint8Array) => ({ combined: async () => Buffer.from(plain).toString('base64') }),
    aesDecryptAsync: async (sealed: Uint8Array) => sealed,
  };
});
jest.mock('expo-secure-store', () => {
  const keys = new Map<string, string>();
  return {
    AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 1,
    getItemAsync: async (name: string) => keys.get(name) ?? null,
    setItemAsync: async (name: string, value: string) => {
      keys.set(name, value);
    },
    deleteItemAsync: async (name: string) => {
      keys.delete(name);
    },
  };
});

/** What the server checks the next link against. It takes that of a request it then refuses. */
let challenge: string;
let refuse: boolean;

function answer(status: number, body: object) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'x-supabase-api-version': '2024-01-01' },
  });
}

const server = async (url: RequestInfo | URL, init?: RequestInit) => {
  const body = JSON.parse(String(init?.body));
  if (String(url).includes('/recover')) {
    challenge = body.code_challenge;
    return refuse ? answer(429, { code: 'over_email_send_rate_limit', message: 'wait' }) : answer(200, {});
  }
  const verifier: string = body.code_verifier;
  const hashed = createHash('sha256').update(verifier).digest('base64url');
  if (challenge !== verifier && challenge !== hashed) {
    return answer(400, { code: 'bad_code_verifier', message: 'no match' });
  }
  return answer(200, {
    access_token: 'a.b.c',
    refresh_token: 'refresh',
    expires_in: 3600,
    token_type: 'bearer',
    user: { id: 'u1' },
  });
};

const events: string[] = [];

beforeAll(() => {
  const client = new GoTrueClient({
    url: 'https://auth.test',
    fetch: server,
    storage: sessionStorage,
    storageKey: 'sb-test-auth-token',
    flowType: 'pkce',
    autoRefreshToken: false,
    detectSessionInUrl: false,
  });
  client.onAuthStateChange((event) => events.push(event));
  Object.assign(supabase, { auth: client });
});

beforeEach(() => {
  events.length = 0;
  refuse = false;
});

const tapLink = () => setSessionFromUrl(`${AUTH_REDIRECT_URL}?code=first`);

it('signs in from a reset link and says that it was a reset', async () => {
  expect((await sendResetEmail('sam@mail.org', AUTH_REDIRECT_URL)).error).toBeNull();
  await expect(tapLink()).resolves.toBe('signed_in');
  expect(events).toContain('PASSWORD_RECOVERY');
});

it.each([
  ['the server takes the refused secret', true],
  ['the server keeps the first secret', false],
])('keeps the first link working after refused requests when %s', async (_name, moves) => {
  await sendResetEmail('sam@mail.org', AUTH_REDIRECT_URL);
  const first = challenge;
  refuse = true;
  expect((await sendResetEmail('sam@mail.org', AUTH_REDIRECT_URL)).error?.status).toBe(429);
  expect((await sendResetEmail('sam@mail.org', AUTH_REDIRECT_URL)).error?.status).toBe(429);
  if (!moves) challenge = first;
  await expect(tapLink()).resolves.toBe('signed_in');
  expect(events).toContain('PASSWORD_RECOVERY');
});
