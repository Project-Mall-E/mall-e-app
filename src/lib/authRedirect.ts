import { supabase } from './supabase';

/** Deep link scheme registered in app.json, AndroidManifest.xml and Info.plist. */
export const AUTH_SCHEME = 'com.celestialdragonfly.malle';

/** Where Supabase sends the user after email confirmation or magic link sign-in. */
export const AUTH_REDIRECT_URL = `${AUTH_SCHEME}://auth/callback`;

export function isAuthDeepLink(url: string | null | undefined): url is string {
  return !!url && url.startsWith(`${AUTH_SCHEME}:`);
}

/**
 * Completes a sign-in from an auth redirect link.
 *
 * The client uses the PKCE flow: starting a sign-up stores a secret (code verifier) on this
 * device, and the link carries only a one-time `code`. exchangeCodeForSession succeeds only
 * when that code matches the stored verifier, so a link made by someone else (login CSRF)
 * or a link opened on another device is rejected. Token pairs in the link are never used.
 */
export async function setSessionFromUrl(url: string): Promise<boolean> {
  try {
    const queryStart = url.indexOf('?');
    if (queryStart === -1) return false;
    const query = url.slice(queryStart + 1).split('#')[0];
    const code = new URLSearchParams(query).get('code');
    if (!code) return false;
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    return !error;
  } catch {
    return false;
  }
}
