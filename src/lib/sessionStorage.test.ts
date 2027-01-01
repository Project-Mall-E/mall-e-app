import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { createClient } from '@supabase/supabase-js';
import { encryptedStorage, lastWrittenVerifier, sessionStorage } from './sessionStorage';

// Real AES-256-GCM from Node stands in for the native module.
jest.mock('expo-crypto', () => {
  const crypto = require('crypto');
  class AESEncryptionKey {
    constructor(public raw: Buffer) {}
    static async generate() {
      return new AESEncryptionKey(crypto.randomBytes(32));
    }
    static async import(text: string) {
      return new AESEncryptionKey(Buffer.from(text, 'base64'));
    }
    async encoded() {
      return this.raw.toString('base64');
    }
  }
  return {
    AESEncryptionKey,
    AESSealedData: { fromCombined: (bytes: Uint8Array) => Buffer.from(bytes) },
    aesEncryptAsync: async (plain: Uint8Array, key: AESEncryptionKey) => {
      const iv = crypto.randomBytes(12);
      const cipher = crypto.createCipheriv('aes-256-gcm', key.raw, iv);
      const body = Buffer.concat([cipher.update(plain), cipher.final()]);
      const all = Buffer.concat([iv, body, cipher.getAuthTag()]);
      return { combined: async () => all.toString('base64') };
    },
    aesDecryptAsync: async (sealed: Buffer, key: AESEncryptionKey) => {
      const decipher = crypto.createDecipheriv('aes-256-gcm', key.raw, sealed.subarray(0, 12));
      decipher.setAuthTag(sealed.subarray(-16));
      return new Uint8Array(Buffer.concat([decipher.update(sealed.subarray(12, -16)), decipher.final()]));
    },
  };
});

jest.mock('expo-secure-store', () => {
  const keys = new Map<string, string>();
  return {
    AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY: 1,
    keys,
    getItemAsync: jest.fn(async (name: string) => keys.get(name) ?? null),
    setItemAsync: jest.fn(async (name: string, value: string) => void keys.set(name, value)),
    deleteItemAsync: jest.fn(async (name: string) => void keys.delete(name)),
  };
});

const mockReport = jest.fn();
jest.mock('./errorReporting', () => ({ reportError: (...args: unknown[]) => mockReport(...args) }));

const keys = (SecureStore as unknown as { keys: Map<string, string> }).keys;
const NAME = 'sb-test-auth-token';
const SESSION = JSON.stringify({ access_token: 'access-aaa', refresh_token: 'refresh-bbb', name: 'Zoë 東京' });
const raw = () => AsyncStorage.getItem(NAME);

beforeEach(async () => {
  jest.clearAllMocks();
  keys.clear();
  await AsyncStorage.clear();
});
afterEach(() => jest.restoreAllMocks());

it('returns what was written and keeps no token text in storage', async () => {
  await encryptedStorage.setItem(NAME, SESSION);

  expect(await encryptedStorage.getItem(NAME)).toBe(SESSION);
  expect(await raw()).not.toMatch(/access-aaa|refresh-bbb|_token/);
  expect(keys.get(NAME)).toBeDefined();
});

it('uses a new nonce for each write', async () => {
  await encryptedStorage.setItem(NAME, SESSION);
  const first = await raw();
  await encryptedStorage.setItem(NAME, SESSION);

  expect(await raw()).not.toBe(first);
});

it('returns null when nothing is saved', async () => {
  expect(await encryptedStorage.getItem(NAME)).toBeNull();
});

it('keeps an old plain text session and replaces it with the encrypted form', async () => {
  await AsyncStorage.setItem(NAME, SESSION);

  expect(await encryptedStorage.getItem(NAME)).toBe(SESSION);
  expect(await raw()).toMatch(/^enc:v1:/);
  expect(await raw()).not.toContain('refresh-bbb');
  expect(await encryptedStorage.getItem(NAME)).toBe(SESSION);
});

it('keeps the user signed in when the old session cannot be encrypted yet', async () => {
  await AsyncStorage.setItem(NAME, SESSION);
  (SecureStore.setItemAsync as jest.Mock).mockRejectedValueOnce(new Error('keystore busy'));

  expect(await encryptedStorage.getItem(NAME)).toBe(SESSION);
  expect(await raw()).toBe(SESSION);
  expect(mockReport.mock.calls).toEqual([['Could not encrypt the saved session', expect.any(Error)]]);
});

it('reports a key that cannot be read, and the session it could not open, without their values', async () => {
  await encryptedStorage.setItem(NAME, SESSION);
  const failure = new Error('keystore busy');
  jest.mocked(SecureStore.getItemAsync).mockRejectedValueOnce(failure);

  expect(await encryptedStorage.getItem(NAME)).toBeNull();

  expect(mockReport.mock.calls).toEqual([
    ['Could not read the session key', failure],
    ['Could not read the saved session', expect.objectContaining({ message: 'No key for the saved session' })],
  ]);
});

it('reports nothing when the session is read and written without trouble', async () => {
  await encryptedStorage.setItem(NAME, SESSION);
  await encryptedStorage.getItem(NAME);

  expect(mockReport).not.toHaveBeenCalled();
});

it('removes the value and its key, and only those', async () => {
  await encryptedStorage.setItem(NAME, SESSION);
  await encryptedStorage.setItem(`${NAME}-code-verifier`, '"verifier-ccc"');

  await encryptedStorage.removeItem(`${NAME}-code-verifier`);

  expect([...keys.keys()]).toEqual([NAME]);
  expect(await encryptedStorage.getItem(NAME)).toBe(SESSION);

  await encryptedStorage.removeItem(NAME);

  expect(await raw()).toBeNull();
  expect(keys.size).toBe(0);
});

it.each([
  ['changed ciphertext', async () => AsyncStorage.setItem(NAME, `${(await raw())!.slice(0, -8)}AAAAAAA=`)],
  ['not base64', async () => AsyncStorage.setItem(NAME, 'enc:v1:%%%')],
  ['neither encrypted nor JSON', async () => AsyncStorage.setItem(NAME, '{"access_')],
  ['lost key', async () => void keys.clear()],
  [
    'unreadable key',
    async () =>
      void (SecureStore.getItemAsync as jest.Mock).mockRejectedValueOnce(new Error('could not decrypt')),
  ],
])('returns null and can save again: %s', async (_case, damage) => {
  await encryptedStorage.setItem(NAME, SESSION);
  await damage();

  expect(await encryptedStorage.getItem(NAME)).toBeNull();
  await encryptedStorage.setItem(NAME, '"new"');
  expect(await encryptedStorage.getItem(NAME)).toBe('"new"');
});

it('keeps the session when the key cannot be read for a moment', async () => {
  await encryptedStorage.setItem(NAME, SESSION);
  (SecureStore.getItemAsync as jest.Mock).mockRejectedValueOnce(new Error('keystore busy'));

  expect(await encryptedStorage.getItem(NAME)).toBeNull();
  expect(await encryptedStorage.getItem(NAME)).toBe(SESSION);
});

it('can save again after the key became unreadable', async () => {
  keys.set(NAME, 'old');
  (SecureStore.getItemAsync as jest.Mock).mockRejectedValueOnce(new Error('could not decrypt'));

  await encryptedStorage.setItem(NAME, SESSION);

  expect(await encryptedStorage.getItem(NAME)).toBe(SESSION);
});

it('makes one key when two first writes overlap', async () => {
  await Promise.all([encryptedStorage.setItem(NAME, '"one"'), encryptedStorage.setItem(NAME, '"two"')]);

  expect(SecureStore.setItemAsync).toHaveBeenCalledTimes(1);
  expect(await encryptedStorage.getItem(NAME)).toBe('"two"');
});

it('does not bring back a removed session while converting it', async () => {
  await AsyncStorage.setItem(NAME, SESSION);

  await Promise.all([encryptedStorage.getItem(NAME), encryptedStorage.removeItem(NAME)]);

  expect(await raw()).toBeNull();
  expect(keys.size).toBe(0);
});

it('leaves nothing behind after the Supabase client signs out', async () => {
  const client = createClient('https://test.supabase.co', 'anon', {
    auth: { storage: encryptedStorage, storageKey: NAME, autoRefreshToken: false, flowType: 'pkce' },
    global: { fetch: jest.fn(async () => new Response(null, { status: 204 })) },
  });
  await AsyncStorage.setItem(
    NAME,
    JSON.stringify({
      access_token: 'access-aaa',
      refresh_token: 'refresh-bbb',
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      token_type: 'bearer',
      user: { id: 'user-1' },
    })
  );

  const { data } = await client.auth.getSession();
  expect(data.session?.refresh_token).toBe('refresh-bbb');
  expect((await client.auth.signOut()).error).toBeNull();

  expect(await AsyncStorage.getAllKeys()).toEqual([]);
  expect(keys.size).toBe(0);
});

it('saves nothing, and says so, when the session cannot be encrypted', async () => {
  jest.mocked(SecureStore.setItemAsync).mockRejectedValueOnce(new Error('keystore unavailable'));

  await expect(encryptedStorage.setItem(NAME, SESSION)).rejects.toThrow('keystore unavailable');
  expect(await raw()).toBeNull();
});

describe('lastWrittenVerifier', () => {
  const KEY = 'sb-test-auth-token-code-verifier';

  it('remembers what was saved under the name, also after removal, and not under a longer one', async () => {
    await sessionStorage.setItem(KEY, '"first"');
    await sessionStorage.setItem(KEY, '"second/recovery"');
    await sessionStorage.removeItem(KEY);
    await sessionStorage.setItem('sb-test-auth-token-flows-code-verifier', '["a"]');
    expect(lastWrittenVerifier(KEY)).toBe('"second/recovery"');
  });
});
