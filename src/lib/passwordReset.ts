// What the phone keeps for a password reset.
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AuthError } from '@supabase/supabase-js';
import { AUTH_REDIRECT_URL } from './authRedirect';
import { lastWrittenVerifier, sessionStorage } from './sessionStorage';
import { supabase } from './supabase';
import { reportError } from './errorReporting';

/** The account that opened a reset link and has not saved a new password yet. */
const OPEN_KEY = '@mall_e_password_reset_open';
/** Set while the last email this phone asked for was a password reset. */
const ASKED_KEY = '@mall_e_password_reset_asked';
/**
 * The secret of a reset request that the server refused. It is encrypted like the session,
 * so the name may hold only the characters SecureStore takes: letters, digits, `.`, `-`, `_`.
 */
const SPARE_KEY = 'mall-e-password-reset-spare';

/** Where the client keeps the secret that the next link is checked against. */
const verifierKey = () => `${supabase.auth['storageKey']}-code-verifier`;

/**
 * Asks for a reset email.
 *
 * The client saves a new link secret for each request and removes it when the request fails,
 * which would break the link sent before. The server, however, can already check that older
 * link against the secret of the refused request. So both are kept: the earlier one in the
 * client's place, the refused one as a spare (see `restoreSpareVerifier`).
 */
export async function sendResetEmail(email: string): Promise<{ error: AuthError | null }> {
  const before = await sessionStorage.getItem(verifierKey());
  let sent = false;
  try {
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: AUTH_REDIRECT_URL });
    sent = !error;
    return { error };
  } finally {
    // A storage failure here must not change the answer: the email was or was not sent.
    await keepSecrets(sent, before).catch((error) => reportError('Error saving the password reset state', error));
  }
}

async function keepSecrets(sent: boolean, before: string | null): Promise<void> {
  if (sent) return forgetSpareVerifier();
  const refused = lastWrittenVerifier(verifierKey());
  if (before !== null) await sessionStorage.setItem(verifierKey(), before);
  if (refused !== null && refused !== before) await sessionStorage.setItem(SPARE_KEY, refused);
}

/** Puts the spare secret in the client's place. False when there is none. */
export async function restoreSpareVerifier(): Promise<boolean> {
  const spare = await sessionStorage.getItem(SPARE_KEY);
  if (spare === null) return false;
  await sessionStorage.setItem(verifierKey(), spare);
  return true;
}

export const forgetSpareVerifier = () => sessionStorage.removeItem(SPARE_KEY);

async function read(key: string): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(key);
  } catch (error) {
    reportError('Error reading the password reset state', error);
    return null;
  }
}

function write(key: string, value: string | null): void {
  const done = value === null ? AsyncStorage.removeItem(key) : AsyncStorage.setItem(key, value);
  done.catch((error) => reportError('Error saving the password reset state', error));
}

export const readOpenReset = () => read(OPEN_KEY);
export const saveOpenReset = (userId: string | null) => write(OPEN_KEY, userId);
export const readResetAsked = async () => (await read(ASKED_KEY)) !== null;
export const saveResetAsked = (asked: boolean) => write(ASKED_KEY, asked ? '1' : null);
