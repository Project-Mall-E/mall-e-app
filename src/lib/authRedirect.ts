import { supabase } from './supabase';
import { forgetSpareVerifier, restoreSpareVerifier } from './passwordReset';

/** Deep link scheme registered in app.json, AndroidManifest.xml and Info.plist. */
export const AUTH_SCHEME = 'com.celestialdragonfly.malle';

/** Where Supabase sends the user after email confirmation or magic link sign-in. */
export const AUTH_REDIRECT_URL = `${AUTH_SCHEME}://auth/callback`;

export function isAuthDeepLink(url: string | null | undefined): url is string {
  return !!url && url.startsWith(`${AUTH_SCHEME}:`);
}

/** Why an email link did not sign the user in. */
export type LinkFailure = 'expired' | 'other_phone' | 'offline' | 'invalid';

export type LinkResult = 'signed_in' | LinkFailure;

// The server's codes for a link that is too old or was used before.
const EXPIRED_CODES = ['otp_expired', 'flow_state_expired', 'flow_state_not_found'];

/** Query and fragment parameters together: the server puts link errors in either. */
function linkParams(url: string): URLSearchParams {
  const start = url.search(/[?#]/);
  return new URLSearchParams(start === -1 ? '' : url.slice(start + 1).replace(/[?#]/g, '&'));
}

function failureFor(error: { name?: string; code?: string }): LinkFailure {
  if (error.name === 'AuthRetryableFetchError') return 'offline';
  if (error.name === 'AuthPKCECodeVerifierMissingError' || error.code === 'bad_code_verifier') return 'other_phone';
  return EXPIRED_CODES.includes(error.code ?? '') ? 'expired' : 'invalid';
}

/**
 * Completes a sign-in from an auth redirect link.
 *
 * The client uses the PKCE flow: starting a sign-up stores a secret (code verifier) on this
 * device, and the link carries only a one-time `code`. exchangeCodeForSession succeeds only
 * when that code matches the stored verifier, so a link made by someone else (login CSRF)
 * or a link opened on another device is rejected. Token pairs in the link are never used.
 * The link and its code must not be logged.
 */
export async function setSessionFromUrl(url: string): Promise<LinkResult> {
  try {
    const params = linkParams(url);
    const errorCode = params.get('error_code');
    if (errorCode || params.get('error')) return failureFor({ code: errorCode ?? undefined });
    const code = params.get('code');
    if (!code) return 'invalid';
    let { error } = await supabase.auth.exchangeCodeForSession(code);
    // A wrong secret does not use up the link, so the spare one can be tried.
    if (error && failureFor(error) === 'other_phone' && (await restoreSpareVerifier())) {
      ({ error } = await supabase.auth.exchangeCodeForSession(code));
    }
    if (error) return failureFor(error);
    await forgetSpareVerifier().catch(() => {});
    return 'signed_in';
  } catch {
    return 'invalid';
  }
}
