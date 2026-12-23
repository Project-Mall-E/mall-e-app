import { createClient } from '@supabase/supabase-js';

export const WRONG_PASSWORD = 'The current password is wrong.';
const CHECK_FAILED = 'Could not check your password. Check your connection and try again.';
const TOO_MANY = 'Too many attempts. Wait a few minutes and try again.';

/** A client of its own, kept in memory only, so the check never replaces the app's saved session. */
function probeClient() {
  return createClient(
    process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
    process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '',
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
        storageKey: 'password-check',
      },
    },
  );
}

/** Returns an error message, or null when the password belongs to the email. */
export async function verifyPassword(email: string, password: string): Promise<string | null> {
  try {
    const probe = probeClient();
    const { error } = await probe.auth.signInWithPassword({ email, password });
    if (error) {
      if (error.code === 'invalid_credentials') return WRONG_PASSWORD;
      return error.status === 429 ? TOO_MANY : CHECK_FAILED;
    }
    // Ends the session the check just opened. A failure here leaves an unused session, not a wrong answer.
    await probe.auth.signOut({ scope: 'local' }).catch(() => undefined);
    return null;
  } catch {
    return CHECK_FAILED;
  }
}
