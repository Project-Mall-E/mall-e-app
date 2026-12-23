import { supabase } from './supabase';
import { verifyPassword } from './verifyPassword';

export const DELETE_ACCOUNT_FUNCTION = 'delete-account';

const DELETE_FAILED = 'Could not delete your account.';

/** The function answers failures with `{ error }`; invoke() hides that behind a generic message. */
async function describeInvokeError(error: { message?: string; context?: unknown }): Promise<string> {
  const response = error.context as { json?: () => Promise<{ error?: unknown }> } | undefined;
  if (response && typeof response.json === 'function') {
    try {
      const body = await response.json();
      if (typeof body?.error === 'string' && body.error) return body.error;
    } catch {
      // Body is not JSON: fall back to the generic message.
    }
  }
  return error.message || DELETE_FAILED;
}

export type PasswordProof = { email: string; password: string };

/**
 * Asks the Edge Function to delete the signed-in user's data and auth record.
 * `proof` is required for an account with a password. It is checked here first, then by the function.
 */
export async function requestAccountDeletion(proof?: PasswordProof): Promise<{ error: string | null }> {
  try {
    if (proof) {
      const problem = await verifyPassword(proof.email, proof.password);
      if (problem) return { error: problem };
    }
    const { error } = await supabase.functions.invoke(DELETE_ACCOUNT_FUNCTION, {
      method: 'POST',
      ...(proof ? { body: { current_password: proof.password } } : {}),
    });
    if (error) return { error: await describeInvokeError(error) };
    return { error: null };
  } catch (e) {
    return { error: e instanceof Error && e.message ? e.message : DELETE_FAILED };
  }
}

export type PasswordChangeResult = {
  error: string | null;
  /** False when the password changed but the other sessions are still signed in. */
  othersSignedOut?: boolean;
};

/** Changes the password after checking the current one, then signs out every other session. */
export async function changePassword(
  email: string,
  currentPassword: string,
  password: string,
): Promise<PasswordChangeResult> {
  try {
    const problem = await verifyPassword(email, currentPassword);
    if (problem) return { error: problem };
    const { error } = await supabase.auth.updateUser({ password, current_password: currentPassword });
    if (error) return { error: error.message };
  } catch (e) {
    return { error: e instanceof Error && e.message ? e.message : 'Could not change your password.' };
  }
  try {
    const { error } = await supabase.auth.signOut({ scope: 'others' });
    return { error: null, othersSignedOut: !error };
  } catch {
    return { error: null, othersSignedOut: false };
  }
}
