import { createClient } from '@supabase/supabase-js';
import { installWebCrypto } from './webCryptoPolyfill';

// Node's real SHA-256 and random source stand in for the native module.
jest.mock('expo-crypto', () => {
  const node = require('crypto');
  return {
    CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
    digest: async (_algorithm: string, data: Uint8Array) =>
      new Uint8Array(node.createHash('sha256').update(data).digest()).buffer,
    getRandomValues: <T extends Uint8Array | Uint32Array>(array: T): T => node.randomFillSync(array),
  };
});

const original = Object.getOwnPropertyDescriptor(globalThis, 'crypto');

// React Native starts with no `crypto` at all.
beforeEach(() => {
  Object.defineProperty(globalThis, 'crypto', { value: undefined, writable: true, configurable: true });
});

afterAll(() => {
  if (original) Object.defineProperty(globalThis, 'crypto', original);
});

type Sent = { url: string; body: { code_challenge: string; code_challenge_method: string } };

/** Starts a sign-up and an email link with the real supabase-js client and records what it sends. */
async function startSignIns() {
  const sent: Sent[] = [];
  const stored: string[] = [];
  const client = createClient('https://example.supabase.co', 'publishable', {
    auth: {
      flowType: 'pkce',
      autoRefreshToken: false,
      storage: {
        getItem: () => null,
        setItem: (_key, value) => void stored.push(value),
        removeItem: () => {},
      },
    },
    global: {
      fetch: async (url, init) => {
        sent.push({ url: String(url), body: JSON.parse(String(init?.body)) });
        return new Response('{}', { status: 200, headers: { 'Content-Type': 'application/json' } });
      },
    },
  });
  await client.auth.signUp({ email: 'someone@example.com', password: 'a-long-password' });
  await client.auth.signInWithOtp({ email: 'someone@example.com' });
  return { sent, stored };
}

it('sends an s256 challenge of the stored verifier, without a warning', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  installWebCrypto();

  const { sent, stored } = await startSignIns();

  expect(sent.map(({ body }) => body.code_challenge_method)).toEqual(['s256', 's256']);
  const verifiers = stored.flatMap((value) => value.match(/[0-9a-f]{112}/g) ?? []);
  const challenges = verifiers.map((verifier) =>
    require('crypto').createHash('sha256').update(verifier).digest('base64url')
  );
  for (const { body } of sent) expect(challenges).toContain(body.code_challenge);
  expect(warn).not.toHaveBeenCalledWith(expect.stringContaining('WebCrypto'));
});

it('rejects a digest it does not provide', async () => {
  installWebCrypto();

  await expect(crypto.subtle.digest('SHA-512', new Uint8Array(1))).rejects.toThrow('SHA-512');
});

it('keeps an existing implementation', () => {
  const existing = { getRandomValues: jest.fn(), subtle: {} };
  Object.defineProperty(globalThis, 'crypto', { value: existing, writable: true, configurable: true });

  installWebCrypto();

  expect(globalThis.crypto).toBe(existing);
  expect(existing.subtle).toEqual({});
});
