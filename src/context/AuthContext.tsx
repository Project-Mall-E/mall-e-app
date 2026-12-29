import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
  ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { AUTH_REDIRECT_URL, setSessionFromUrl, type LinkFailure, type LinkResult } from '../lib/authRedirect';
import type { Profile } from '../types';
import { readSizePreferences } from '../utils/sizeProfile';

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
  /** Emails a sign-in link. No error for an unknown address, so the app does not say who has an account. */
  sendMagicLink: (email: string) => Promise<{ error: Error | null }>;
  /**
   * Sends the sign-up confirmation email again. No error for an unknown or confirmed address
   * (the server sends nothing then), so the app does not say who has an account.
   */
  resendConfirmation: (email: string) => Promise<{ error: Error | null }>;
  /** Completes a sign-in from a link that opened the app. */
  openAuthLink: (url: string) => Promise<void>;
  /** Why the last email link that opened the app did not sign the user in, or null. */
  linkError: LinkFailure | null;
  clearLinkError: () => void;
}

export type ProfileStatus = 'loading' | 'ready' | 'error';

const SEND_LINK_OFFLINE = 'Could not send the link. Check your connection and try again.';
const SEND_LINK_FAILED = 'Could not send the link. Try again later, or sign in with your password.';
const SEND_LINK_TOO_SOON = 'Please wait a moment before you ask for another link.';

function sendLinkError(error: { name?: string; code?: string; status?: number }): Error | null {
  // The server's answer for an address with no account, because a link never creates one.
  if (error.code === 'otp_disabled') return null;
  if (error.status === 429) return new Error(SEND_LINK_TOO_SOON);
  if (error.name === 'AuthRetryableFetchError') return new Error(SEND_LINK_OFFLINE);
  return new Error(SEND_LINK_FAILED);
}

// The server's default minimum time between two emails to one address.
const RESEND_WAIT_MS = 60_000;
const RESEND_OFFLINE = 'No email was sent. Check your connection and try again.';
const RESEND_FAILED = 'No email was sent. Try again later, or sign in with your password.';
const RESEND_TOO_SOON = 'Please wait a minute before you ask for another email. No new email was sent.';

function resendError(error: { name?: string; status?: number }): Error {
  if (error.status === 429) return new Error(RESEND_TOO_SOON);
  if (error.name === 'AuthRetryableFetchError') return new Error(RESEND_OFFLINE);
  return new Error(RESEND_FAILED);
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, username, first_name, last_name, avatar_url, created_at, updated_at, onboarded_at, gender_preference, shopping_for, size_preferences, category_preferences, price_min, price_max')
    .eq('id', userId)
    .single();
  // PGRST116: no profile row yet. Any other error is a failed query, so let the caller see it.
  if (error) {
    if (error.code === 'PGRST116') return null;
    throw new Error(error.message);
  }
  return { ...data, size_preferences: readSizePreferences(data.size_preferences) };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileStatus, setProfileStatus] = useState<ProfileStatus>('loading');
  const [linkError, setLinkError] = useState<LinkFailure | null>(null);
  // One result for each link, because the phone can deliver the same link twice.
  const linkResults = useRef(new Map<string, Promise<LinkResult>>());
  // When each address last got an answer of "sent", to refuse a request that is too soon.
  const resentAt = useRef(new Map<string, number>());
  // The user whose profile is already loaded, so a token refresh does not show the loading screen again.
  const loadedFor = useRef<string | null>(null);
  // Counts profile loads, so a slow older load cannot overwrite the result of a newer one.
  const loadSeq = useRef(0);
  // The load that has not answered yet. A second event for the same user shares it.
  const pendingLoad = useRef<{ userId: string; seq: number } | null>(null);
  // The user of the last load, failed or not: a start or renewed token event for them asks nothing new.
  const requestedFor = useRef<string | null>(null);
  // The signed-in user right now, so a reload that finishes after sign-out or a user switch is dropped.
  const activeUserId = useRef<string | null>(null);

  /** Sign-in and app start: shows the loading state, and an error state when the fetch fails. */
  const loadProfileWithStatus = useCallback(
    (userId: string) => {
      // A load that a sign-out or a newer load replaced has an old number, so it is not shared.
      if (pendingLoad.current?.userId === userId && pendingLoad.current.seq === loadSeq.current) return;
      const seq = ++loadSeq.current;
      pendingLoad.current = { userId, seq };
      requestedFor.current = userId;
      const settle = () => {
        if (pendingLoad.current?.seq === seq) pendingLoad.current = null;
      };
      if (loadedFor.current === userId) {
        // Same user, signed in again: keep what is on screen and refresh quietly.
        fetchProfile(userId)
          .then((p) => {
            settle();
            if (seq === loadSeq.current) setProfile(p);
          })
          .catch(settle);
        return;
      }
      // Another account: forget the earlier one, so a switch back loads in full and ends the loading state.
      loadedFor.current = null;
      setProfileStatus('loading');
      fetchProfile(userId)
        .then((p) => {
          settle();
          if (seq !== loadSeq.current) return;
          loadedFor.current = userId;
          setProfile(p);
          setProfileStatus('ready');
        })
        .catch(() => {
          settle();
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
    // INITIAL_SESSION gives the saved session, so there is no separate getSession() call.
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      // A failed link no longer matters once the user is in, and must not greet them after sign-out.
      if (s || event === 'SIGNED_OUT') setLinkError(null);
      activeUserId.current = s?.user?.id ?? null;
      setUser(s?.user ?? null);
      if (s?.user?.id) {
        const nothingNew = event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED';
        if (!nothingNew || requestedFor.current !== s.user.id) loadProfileWithStatus(s.user.id);
      } else {
        loadSeq.current++;
        loadedFor.current = null;
        requestedFor.current = null;
        setProfile(null);
        setProfileStatus('ready');
      }
      setLoading(false);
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

  const sendMagicLink = useCallback(async (email: string): Promise<{ error: Error | null }> => {
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: { shouldCreateUser: false, emailRedirectTo: AUTH_REDIRECT_URL },
      });
      return { error: error ? sendLinkError(error) : null };
    } catch {
      return { error: new Error(SEND_LINK_FAILED) };
    }
  }, []);

  const resendConfirmation = useCallback(async (email: string): Promise<{ error: Error | null }> => {
    const key = email.toLowerCase();
    const last = resentAt.current.get(key);
    // Refused here too, because the server answers "sent" to any address it has nothing to send to.
    if (last !== undefined && Date.now() - last < RESEND_WAIT_MS) return { error: new Error(RESEND_TOO_SOON) };
    try {
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email,
        options: { emailRedirectTo: AUTH_REDIRECT_URL },
      });
      if (error) return { error: resendError(error) };
      resentAt.current.set(key, Date.now());
      return { error: null };
    } catch {
      return { error: new Error(RESEND_FAILED) };
    }
  }, []);

  const openAuthLink = useCallback(async (url: string) => {
    setLinkError(null);
    let pending = linkResults.current.get(url);
    if (!pending) {
      pending = setSessionFromUrl(url);
      linkResults.current.set(url, pending);
    }
    const result = await pending;
    if (result === 'signed_in') {
      // A link works once, so a later tap on it reports a used link without asking the server.
      linkResults.current.set(url, Promise.resolve('expired'));
      return;
    }
    // Other links on the app scheme are not sign-in links, and a signed-in user needs no message.
    if (url.startsWith(AUTH_REDIRECT_URL) && !activeUserId.current) setLinkError(result);
  }, []);

  const clearLinkError = useCallback(() => setLinkError(null), []);

  const signOut = useCallback(async () => {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    setSession(null);
    activeUserId.current = null;
    setUser(null);
    loadSeq.current++;
    loadedFor.current = null;
    requestedFor.current = null;
    setProfile(null);
    setProfileStatus('ready');
  }, []);

  const value = useMemo(
    () => ({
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
      sendMagicLink,
      resendConfirmation,
      openAuthLink,
      linkError,
      clearLinkError,
    }),
    [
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
      sendMagicLink,
      resendConfirmation,
      openAuthLink,
      linkError,
      clearLinkError,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}
