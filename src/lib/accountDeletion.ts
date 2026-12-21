import { supabase } from './supabase';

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

/** Asks the Edge Function to delete the signed-in user's data and auth record. */
export async function requestAccountDeletion(): Promise<{ error: string | null }> {
  try {
    const { error } = await supabase.functions.invoke(DELETE_ACCOUNT_FUNCTION, { method: 'POST' });
    if (error) return { error: await describeInvokeError(error) };
    return { error: null };
  } catch (e) {
    return { error: e instanceof Error && e.message ? e.message : DELETE_FAILED };
  }
}

/** Changes the password of the current session. */
export async function changePassword(password: string): Promise<{ error: string | null }> {
  try {
    const { error } = await supabase.auth.updateUser({ password });
    return { error: error ? error.message : null };
  } catch (e) {
    return { error: e instanceof Error && e.message ? e.message : 'Could not change your password.' };
  }
}
