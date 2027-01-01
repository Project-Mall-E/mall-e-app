import { useAuth } from '../context/AuthContext';
import { useUserSelector } from '../context/UserContext';

export type AccountGate = 'loading' | 'signedOut' | 'profileError' | 'savedItemsError' | 'onboarding' | 'ready';

/** What stands between the user and their account. The order of the checks matters. */
export function useAccountGate(): AccountGate {
  const { session, loading, profile, profileStatus } = useAuth();
  const accountDataStatus = useUserSelector((values) => values.accountDataStatus);

  // With a session, wait for the profile too, so a returning user never sees a flash of onboarding.
  // Also wait for the saved items, so a tap cannot be lost before they load.
  if (loading || (session != null && (profileStatus === 'loading' || accountDataStatus === 'loading'))) {
    return 'loading';
  }
  if (session == null) return 'signedOut';
  // The profile may already be onboarded, so a failed load must not fall through to onboarding.
  if (profileStatus === 'error') return 'profileError';
  if (accountDataStatus === 'error') return 'savedItemsError';
  // A missing profile row cannot be saved to, so it goes to the app as before.
  if (profile != null && !profile.onboarded_at) return 'onboarding';
  return 'ready';
}
