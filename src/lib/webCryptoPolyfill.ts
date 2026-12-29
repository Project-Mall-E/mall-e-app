import { CryptoDigestAlgorithm, digest, getRandomValues } from 'expo-crypto';
import { Platform } from 'react-native';

/**
 * React Native has no WebCrypto, so supabase-js would send the PKCE code verifier itself as the
 * challenge ("plain"). This adds the two calls it needs, backed by expo-crypto.
 * getRandomValues must come with subtle: once `crypto` exists, supabase-js calls it for the verifier.
 */
export function installWebCrypto(): void {
  // Browsers have their own.
  if (Platform.OS === 'web') return;

  const target = globalThis as { crypto?: object };
  const crypto = (target.crypto ?? {}) as { getRandomValues?: unknown; subtle?: unknown };
  crypto.getRandomValues ??= getRandomValues;
  crypto.subtle ??= {
    digest: (algorithm: string, data: BufferSource) =>
      algorithm === CryptoDigestAlgorithm.SHA256
        ? digest(CryptoDigestAlgorithm.SHA256, data)
        : Promise.reject(new Error(`Unsupported digest algorithm: ${algorithm}`)),
  };
  target.crypto = crypto;
}
