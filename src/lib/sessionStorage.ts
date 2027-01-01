// Storage for the Supabase auth session and PKCE code verifier.
//
// Each value is encrypted with AES-256-GCM before it goes to AsyncStorage. The key is in
// SecureStore (Android Keystore / iOS Keychain), which cannot hold the value itself: one
// SecureStore entry is limited to about 2 KB and a session can be larger.
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AESEncryptionKey, AESSealedData, aesDecryptAsync, aesEncryptAsync } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { reportError } from './errorReporting';

const PREFIX = 'enc:v1:';

// Readable while the phone is locked (tokens refresh in the background), never copied to another phone.
const KEY_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

/** The saved key, or null when there is none or it can no longer be read. */
async function readKey(name: string): Promise<AESEncryptionKey | null> {
  try {
    const saved = await SecureStore.getItemAsync(name, KEY_OPTIONS);
    return saved ? await AESEncryptionKey.import(saved, 'base64') : null;
  } catch (error) {
    reportError('Could not read the session key', error);
    return null;
  }
}

async function createKey(name: string): Promise<AESEncryptionKey> {
  const key = await AESEncryptionKey.generate();
  await SecureStore.setItemAsync(name, await key.encoded('base64'), KEY_OPTIONS);
  return key;
}

async function encrypt(name: string, value: string): Promise<void> {
  const key = (await readKey(name)) ?? (await createKey(name));
  const sealed = await aesEncryptAsync(new TextEncoder().encode(value), key);
  await AsyncStorage.setItem(name, PREFIX + (await sealed.combined('base64')));
}

async function decrypt(name: string, stored: string): Promise<string> {
  const key = await readKey(name);
  if (!key) throw new Error('No key for the saved session');
  const bytes = Uint8Array.from(atob(stored.slice(PREFIX.length)), (c) => c.charCodeAt(0));
  const plain = await aesDecryptAsync(AESSealedData.fromCombined(bytes), key);
  return new TextDecoder().decode(plain as Uint8Array);
}

/** Earlier versions of the app saved the value as plain JSON. */
function isJson(value: string): boolean {
  try {
    JSON.parse(value);
    return true;
  } catch {
    return false;
  }
}

async function remove(name: string): Promise<void> {
  await AsyncStorage.removeItem(name);
  await SecureStore.deleteItemAsync(name, KEY_OPTIONS);
}

// One operation at a time per item, so two first writes cannot each make a key, and a read
// that converts old plain text cannot bring back a value that a sign-out just removed.
const queues = new Map<string, Promise<unknown>>();

function inOrder<T>(name: string, task: () => Promise<T>): Promise<T> {
  const result = (queues.get(name) ?? Promise.resolve()).then(task, task);
  queues.set(name, result.catch(() => {}));
  return result;
}

export const encryptedStorage = {
  /** Never throws: an unreadable value counts as signed out. */
  getItem(name: string): Promise<string | null> {
    return inOrder(name, async () => {
      try {
        const stored = await AsyncStorage.getItem(name);
        if (stored === null) return null;

        if (stored.startsWith(PREFIX)) return await decrypt(name, stored);

        if (!isJson(stored)) throw new Error('The saved session is damaged');

        // Replace the old plain text with the encrypted form. If that fails, keep the user
        // signed in and try again on the next read.
        await encrypt(name, stored).catch((error) => {
          reportError('Could not encrypt the saved session', error);
        });
        return stored;
      } catch (error) {
        // Nothing is deleted: a failure that passes must not sign the user out for good.
        // A new sign-in overwrites the value.
        reportError('Could not read the saved session', error);
        return null;
      }
    });
  },

  setItem(name: string, value: string): Promise<void> {
    return inOrder(name, () => encrypt(name, value));
  },

  removeItem(name: string): Promise<void> {
    return inOrder(name, () => remove(name));
  },
};

// SecureStore has no web version, so the web build keeps plain AsyncStorage.
const platformStorage = Platform.OS === 'web' ? AsyncStorage : encryptedStorage;

const writtenVerifiers = new Map<string, string>();

/**
 * The last value saved under a link secret's name, also after it was removed again. The client
 * has more than one name that ends this way, so the caller gives the exact one.
 */
export const lastWrittenVerifier = (name: string) => writtenVerifiers.get(name) ?? null;

export const sessionStorage = {
  getItem: (name: string) => platformStorage.getItem(name),
  setItem(name: string, value: string): Promise<void> {
    if (name.endsWith('-code-verifier')) writtenVerifiers.set(name, value);
    return platformStorage.setItem(name, value);
  },
  removeItem: (name: string) => platformStorage.removeItem(name),
};
