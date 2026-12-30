/** The only file that writes the `profiles` table. Reads stay in AuthContext. */
import type { TablesUpdate } from '../types/database';
import { reportError } from './errorReporting';
import { supabase } from './supabase';

export type ProfileFailureKind = 'offline' | 'usernameTaken' | 'noProfile' | 'unknown';
export type ProfileFailure = { kind: ProfileFailureKind };
export type ProfileChanges = Omit<TablesUpdate<'profiles'>, 'id' | 'created_at' | 'updated_at'>;

const UNIQUE_VIOLATION = '23505';

const FAILURE_TEXT: Record<ProfileFailureKind, string> = {
  offline: 'Could not save. Check your connection and try again.',
  usernameTaken: 'That username is already taken. Try another.',
  noProfile: 'Could not find your profile to update. Try again later.',
  unknown: 'Could not save. Try again later.',
};

/** What to tell the user. The database's own words can repeat the row, so they are never shown. */
export const profileFailureText = ({ kind }: ProfileFailure): string => FAILURE_TEXT[kind];

export function createProfileStore(client: Pick<typeof supabase, 'from'>) {
  return {
    /** Writes the changed columns of the user's own row. Resolves to why it failed, or null. */
    async save(userId: string, changes: ProfileChanges): Promise<ProfileFailure | null> {
      try {
        const { data, error, status } = await client
          .from('profiles')
          .update({ ...changes, updated_at: new Date().toISOString() })
          .eq('id', userId)
          .select('id');
        if (error) {
          if (error.code === UNIQUE_VIOLATION) return { kind: 'usernameTaken' };
          // No code and no HTTP status: the server never answered.
          if (!error.code && !status) return { kind: 'offline' };
          reportError('Error saving the profile', error);
          return { kind: 'unknown' };
        }
        // An update that matches no row returns no error, so check for a row.
        return data && data.length > 0 ? null : { kind: 'noProfile' };
      } catch (error) {
        reportError('Error saving the profile', error);
        return { kind: 'unknown' };
      }
    },
  };
}

export const profileStore = createProfileStore(supabase);
