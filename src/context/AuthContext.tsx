import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
  ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { AUTH_REDIRECT_URL } from '../lib/authRedirect';
import type { Profile } from '../types';

export interface SignUpParams {
  email: string;
  password: string;
  username: string;
  firstName: string;
  lastName: string;
}

interface AuthContextType {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  /** `loading` until the first profile fetch for the signed-in user ends. `error` means the fetch failed. */
  profileStatus: ProfileStatus;
  /** Fetches the profile again after a failed load. */
  retryProfile: () => void;
  signUp: (params: SignUpParams) => Promise<{ error: Error | null }>;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

export type ProfileStatus = 'loading' | 'ready' | 'error';

const AuthContext = createContext<AuthContextType | undefined>(undefined);

async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, username, first_name, last_name, avatar_url, created_at, updated_at, onboarded_at, gender_preference, category_preferences, price_min, price_max')
    .eq('id', userId)
    .single();
  // PGRST116: no profile row yet. Any other error is a failed query, so let the caller see it.
  if (error) {
    if (error.code === 'PGRST116') return null;
    throw new Error(error.message);
  }
  return data as Profile;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileStatus, setProfileStatus] = useState<ProfileStatus>('loading');
  // The user whose profile is already loaded, so a token refresh does not show the loading screen again.
  const loadedFor = useRef<string | null>(null);
  // Counts profile loads, so a slow older load cannot overwrite the result of a newer one.
  const loadSeq = useRef(0);
  // The signed-in user right now, so a reload that finishes after sign-out or a user switch is dropped.
  const activeUserId = useRef<string | null>(null);

  /** Sign-in and app start: shows the loading state, and an error state when the fetch fails. */
  const loadProfileWithStatus = useCallback(
    (userId: string) => {
      const seq = ++loadSeq.current;
      if (loadedFor.current === userId) {
        // Same user (token refresh): keep what is on screen and refresh quietly.
        fetchProfile(userId)
          .then((p) => {
            if (seq === loadSeq.current) setProfile(p);
          })
          .catch(() => {});
        return;
      }
      setProfileStatus('loading');
      fetchProfile(userId)
        .then((p) => {
          if (seq !== loadSeq.current) return;
          loadedFor.current = userId;
          setProfile(p);
          setProfileStatus('ready');
        })
        .catch(() => {
          if (seq !== loadSeq.current) return;
          setProfile(null);
          setProfileStatus('error');
        });
    },
    []
  );

  const refreshProfile = useCallback(async () => {
    const userId = user?.id;
    if (!userId) return;
    // Share the load counter, so an older in-flight load cannot overwrite this result, and this one
    // cannot overwrite a sign-out or another user's sign-in.
    ++loadSeq.current; // older in-flight loads must not overwrite this fresh result
    const p = await fetchProfile(userId);
    // A newer quiet load for the same user must not discard this one: the caller needs the profile
    // published (a save reload failing silently would leave onboarding on screen).
    if (activeUserId.current !== userId) return;
    loadedFor.current = userId;
    setProfile(p);
  }, [user?.id]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session: s } }) => {
      setSession(s);
      activeUserId.current = s?.user?.id ?? null;
      setUser(s?.user ?? null);
      if (s?.user?.id) {
        loadProfileWithStatus(s.user.id);
      } else {
        loadSeq.current++;
        setProfile(null);
        setProfileStatus('ready');
      }
      setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      activeUserId.current = s?.user?.id ?? null;
      setUser(s?.user ?? null);
      if (s?.user?.id) {
        loadProfileWithStatus(s.user.id);
      } else {
        loadSeq.current++;
        loadedFor.current = null;
        setProfile(null);
        setProfileStatus('ready');
      }
    });

    return () => subscription.unsubscribe();
  }, [loadProfileWithStatus]);

  const retryProfile = useCallback(() => {
    if (!user?.id) return;
    loadedFor.current = null;
    loadProfileWithStatus(user.id);
  }, [user?.id, loadProfileWithStatus]);

  const signUp = useCallback(
    async ({
      email,
      password,
      username,
      firstName,
      lastName,
    }: SignUpParams): Promise<{ error: Error | null }> => {
      // These reject when the phone cannot save the session or code verifier.
      try {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              username: username.trim() || undefined,
              first_name: firstName.trim() || undefined,
              last_name: lastName.trim() || undefined,
            },
            emailRedirectTo: AUTH_REDIRECT_URL,
          },
        });
        return { error: error ?? null };
      } catch {
        return { error: new Error('Could not sign up. Try again.') };
      }
    },
    []
  );

  const signIn = useCallback(
    async (email: string, password: string): Promise<{ error: Error | null }> => {
      try {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        return { error: error ?? null };
      } catch {
        return { error: new Error('Could not sign in. Try again.') };
      }
    },
    []
  );

  const signOut = useCallback(async () => {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    setSession(null);
    activeUserId.current = null;
    setUser(null);
    loadSeq.current++;
    loadedFor.current = null;
    setProfile(null);
    setProfileStatus('ready');
  }, []);

  return (
    <AuthContext.Provider
      value={{
        session,
        user,
        profile,
        loading,
        profileStatus,
        retryProfile,
        signUp,
        signIn,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}
