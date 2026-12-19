import { supabase } from './supabase';

export const DELETE_ACCOUNT_FUNCTION = 'delete-account';

/** Asks the Edge Function to delete the signed-in user's data and auth record. */
export async function requestAccountDeletion(): Promise<{ error: string | null }> {
  try {
    const { error } = await supabase.functions.invoke(DELETE_ACCOUNT_FUNCTION, { method: 'POST' });
    if (error) return { error: error.message || 'Could not delete your account.' };
    return { error: null };
  } catch (e) {
    return { error: e instanceof Error && e.message ? e.message : 'Could not delete your account.' };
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
