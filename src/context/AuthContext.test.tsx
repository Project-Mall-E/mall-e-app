import React, { ReactNode } from 'react';
import { renderHook, act, waitFor } from '@testing-library/react-native';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { AuthProvider, useAuth } from './AuthContext';
import { supabase } from '../lib/supabase';

type Answer = { data: unknown; error: { code: string; message: string } | null };

let emit: (event: AuthChangeEvent, session: Session | null) => Promise<void>;
/** One entry per `profiles` request, in order. The test answers each one. */
let requests: { userId: string; answer: (a?: Answer) => Promise<void> }[];

const sessionFor = (id: string) => ({ access_token: `token-${id}`, user: { id } }) as Session;
const rowFor = (id: string) => ({ id, username: `name-${id}` });

beforeEach(() => {
  requests = [];
  // The saved session is also readable directly, as in the real client.
  (supabase.auth.getSession as jest.Mock).mockResolvedValue({ data: { session: sessionFor('u1') } });
  (supabase.auth.onAuthStateChange as jest.Mock).mockImplementation((callback) => {
    emit = async (event, session) => {
      await act(async () => callback(event, session));
    };
    return { data: { subscription: { unsubscribe: jest.fn() } } };
  });
  (supabase.from as jest.Mock).mockImplementation(() => ({
    select: () => ({
      eq: (_column: string, userId: string) => ({
        single: () =>
          new Promise<Answer>((resolve) => {
            requests.push({
              userId,
              answer: async (a = { data: rowFor(userId), error: null }) => {
                await act(async () => resolve(a));
              },
            });
          }),
      }),
    }),
  }));
});

const wrapper = ({ children }: { children: ReactNode }) => <AuthProvider>{children}</AuthProvider>;
const start = () => renderHook(() => useAuth(), { wrapper });

/** A signed-in start that has finished loading. */
async function startSignedIn() {
  const hook = await start();
  await emit('INITIAL_SESSION', sessionFor('u1'));
  await requests[0].answer();
  return hook;
}

describe('profile load', () => {
  it.each([
    ['a saved session', ['SIGNED_IN', 'INITIAL_SESSION']],
    ['a renewed token', ['TOKEN_REFRESHED', 'INITIAL_SESSION']],
    ['the initial event first', ['INITIAL_SESSION', 'TOKEN_REFRESHED', 'SIGNED_IN']],
  ] as const)('sends one request for a cold start with %s', async (_name, events) => {
    const { result } = await start();
    for (const event of events) await emit(event, sessionFor('u1'));
    expect(requests).toHaveLength(1);
    await requests[0].answer();
    await waitFor(() => expect(result.current.profileStatus).toBe('ready'));
    expect(result.current.loading).toBe(false);
    expect(result.current.profile?.username).toBe('name-u1');
    expect(requests).toHaveLength(1);
  });

  it('does not reload or show loading for a renewed token', async () => {
    const { result } = await startSignedIn();
    await emit('TOKEN_REFRESHED', sessionFor('u1'));
    expect(requests).toHaveLength(1);
    expect(result.current.profileStatus).toBe('ready');
  });

  it('keeps the error screen for a renewed token, and Retry loads again', async () => {
    const { result } = await start();
    await emit('INITIAL_SESSION', sessionFor('u1'));
    await requests[0].answer({ data: null, error: { code: '500', message: 'down' } });
    expect(result.current.profileStatus).toBe('error');
    await emit('TOKEN_REFRESHED', sessionFor('u1'));
    expect(result.current.profileStatus).toBe('error');
    expect(requests).toHaveLength(1);
    await act(async () => result.current.retryProfile());
    expect(result.current.profileStatus).toBe('loading');
    await requests[1].answer();
    expect(result.current.profileStatus).toBe('ready');
  });

  it('loads on sign-in, and clears on sign-out', async () => {
    const { result } = await start();
    await emit('INITIAL_SESSION', null);
    expect(result.current.loading).toBe(false);
    expect(result.current.profileStatus).toBe('ready');
    expect(requests).toHaveLength(0);
    await emit('SIGNED_IN', sessionFor('u1'));
    expect(result.current.profileStatus).toBe('loading');
    await requests[0].answer();
    expect(result.current.profile?.username).toBe('name-u1');
    await emit('SIGNED_OUT', null);
    expect(result.current.profile).toBeNull();
    await emit('SIGNED_IN', sessionFor('u1'));
    expect(requests).toHaveLength(2);
  });

  it('sends a new request when the same user signs in again before the old answer', async () => {
    const { result } = await start();
    await emit('INITIAL_SESSION', sessionFor('u1'));
    await emit('SIGNED_OUT', null);
    await emit('SIGNED_IN', sessionFor('u1'));
    expect(requests).toHaveLength(2);
    await requests[1].answer();
    expect(result.current.profileStatus).toBe('ready');
  });

  it('does not let a slow answer for an earlier account replace the current profile', async () => {
    const { result } = await start();
    await emit('INITIAL_SESSION', sessionFor('u1'));
    await emit('SIGNED_IN', sessionFor('u2'));
    expect(requests.map((r) => r.userId)).toEqual(['u1', 'u2']);
    await requests[1].answer();
    await requests[0].answer();
    expect(result.current.profile?.username).toBe('name-u2');
    expect(result.current.profileStatus).toBe('ready');
  });

  it('finishes loading after switching to another account and back', async () => {
    const { result } = await startSignedIn();
    await emit('SIGNED_IN', sessionFor('u2'));
    await emit('SIGNED_IN', sessionFor('u1'));
    await requests[2].answer();
    await requests[1].answer();
    expect(result.current.profileStatus).toBe('ready');
    expect(result.current.profile?.username).toBe('name-u1');
  });
});

describe('reload after a save', () => {
  it('shows the saved values and does not reject when the reload fails', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const { result } = await startSignedIn();
    let done: Promise<void> | undefined;
    await act(async () => {
      done = result.current.refreshProfile({ username: 'saved-name' });
    });
    expect(result.current.profile?.username).toBe('saved-name');
    await requests[1].answer({ data: null, error: { code: '', message: 'Network request failed' } });
    await expect(done).resolves.toBeUndefined();
    expect(result.current.profile?.username).toBe('saved-name');
    jest.restoreAllMocks();
  });
});

describe('sign-in links', () => {
  const otp = () => supabase.auth.signInWithOtp as jest.Mock;
  const exchange = () => supabase.auth.exchangeCodeForSession as jest.Mock;
  const CALLBACK = 'com.celestialdragonfly.malle://auth/callback';

  beforeEach(() => {
    supabase.auth.signInWithOtp = jest.fn().mockResolvedValue({ error: null });
    supabase.auth.exchangeCodeForSession = jest.fn().mockResolvedValue({ error: null });
  });

  it('asks for a link that returns to the app and creates no account', async () => {
    const { result } = await start();
    await expect(result.current.sendMagicLink('sam@example.com')).resolves.toEqual({ error: null });
    expect(otp()).toHaveBeenCalledWith({
      email: 'sam@example.com',
      options: { shouldCreateUser: false, emailRedirectTo: CALLBACK },
    });
  });

  it.each([
    ['an address with no account', { code: 'otp_disabled', status: 422 }, null],
    ['too many requests', { code: 'over_email_send_rate_limit', status: 429 }, 'Please wait a moment before you ask for another link.'],
    ['no network', { name: 'AuthRetryableFetchError', status: 0 }, 'Could not send the link. Check your connection and try again.'],
    ['a server refusal', { code: 'email_address_not_authorized', status: 400 }, 'Could not send the link. Try again later, or sign in with your password.'],
  ])('answers %s', async (_name, error, message) => {
    otp().mockResolvedValue({ error });
    const { result } = await start();
    const answer = await result.current.sendMagicLink('sam@example.com');
    expect(answer.error?.message ?? null).toBe(message);
  });

  it.each([
    ['an expired link', `${CALLBACK}?error=access_denied&error_code=otp_expired`, null, 'expired'],
    ['a link asked for on another phone', `${CALLBACK}?code=abc`, { name: 'AuthPKCECodeVerifierMissingError' }, 'other_phone'],
    ['a link without a code', CALLBACK, null, 'invalid'],
    ['no network', `${CALLBACK}?code=abc`, { name: 'AuthRetryableFetchError' }, 'offline'],
  ])('reports %s', async (_name, url, error, reason) => {
    exchange().mockResolvedValue({ error });
    const { result } = await start();
    await emit('INITIAL_SESSION', null);
    await act(() => result.current.openAuthLink(url));
    expect(result.current.linkError).toBe(reason);
    await act(async () => result.current.clearLinkError());
    expect(result.current.linkError).toBeNull();
  });

  it('asks the server once for a link that arrives twice, and repeats the message', async () => {
    exchange().mockResolvedValue({ error: { code: 'flow_state_expired' } });
    const { result } = await start();
    await emit('INITIAL_SESSION', null);
    await act(async () => {
      await Promise.all([
        result.current.openAuthLink(`${CALLBACK}?code=twice`),
        result.current.openAuthLink(`${CALLBACK}?code=twice`),
      ]);
    });
    await act(async () => result.current.clearLinkError());
    await act(() => result.current.openAuthLink(`${CALLBACK}?code=twice`));
    expect(exchange()).toHaveBeenCalledTimes(1);
    expect(result.current.linkError).toBe('expired');
  });

  it('calls a link that worked and is tapped again a used link', async () => {
    exchange().mockResolvedValue({ error: null });
    const { result } = await start();
    await emit('INITIAL_SESSION', null);
    await act(() => result.current.openAuthLink(`${CALLBACK}?code=once`));
    expect(result.current.linkError).toBeNull();
    await act(() => result.current.openAuthLink(`${CALLBACK}?code=once`));
    expect(exchange()).toHaveBeenCalledTimes(1);
    expect(result.current.linkError).toBe('expired');
  });

  it('keeps a signed-in user signed in and says nothing about a bad link', async () => {
    const { result } = await start();
    await emit('INITIAL_SESSION', sessionFor('u1'));
    await act(() => result.current.openAuthLink(`${CALLBACK}?error=access_denied&error_code=otp_expired`));
    expect(result.current.linkError).toBeNull();
    expect(result.current.session).not.toBeNull();
  });

  it('keeps the report when the start event comes after the link', async () => {
    const { result } = await start();
    await act(() => result.current.openAuthLink(`${CALLBACK}?error=access_denied`));
    await emit('INITIAL_SESSION', null);
    expect(result.current.linkError).toBe('invalid');
  });

  it('says nothing for a link that works or one that is not a sign-in link', async () => {
    const { result } = await start();
    await act(() => result.current.openAuthLink(`${CALLBACK}?code=good`));
    expect(exchange()).toHaveBeenCalledWith('good');
    expect(result.current.linkError).toBeNull();
    await act(() => result.current.openAuthLink('com.celestialdragonfly.malle://expo-development-client/?url=x'));
    expect(result.current.linkError).toBeNull();
  });

  it.each([
    ['a sign-in', 'SIGNED_IN', sessionFor('u1')],
    ['a sign-out', 'SIGNED_OUT', null],
  ] as const)('forgets the failed link after %s', async (_name, event, session) => {
    const { result } = await start();
    await act(() => result.current.openAuthLink(`${CALLBACK}?error=access_denied`));
    await emit(event, session);
    expect(result.current.linkError).toBeNull();
  });
});

describe('sending the confirmation email again', () => {
  const CALLBACK = 'com.celestialdragonfly.malle://auth/callback';
  const resend = () => supabase.auth.resend as jest.Mock;
  beforeEach(() => {
    supabase.auth.resend = jest.fn();
  });

  it('asks for a sign-up email that comes back to the app, once a minute', async () => {
    resend().mockResolvedValue({ error: null });
    const now = jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
    const { result } = await start();
    await expect(result.current.resendConfirmation('sam@mail.org')).resolves.toEqual({ error: null });
    expect(resend()).toHaveBeenCalledWith({
      type: 'signup',
      email: 'sam@mail.org',
      options: { emailRedirectTo: CALLBACK },
    });
    now.mockReturnValue(1_059_000);
    const tooSoon = await result.current.resendConfirmation('Sam@mail.org');
    expect(tooSoon.error?.message).toMatch(/wait a minute.*No new email was sent/);
    expect(resend()).toHaveBeenCalledTimes(1);
    now.mockReturnValue(1_060_000);
    await expect(result.current.resendConfirmation('sam@mail.org')).resolves.toEqual({ error: null });
    expect(resend()).toHaveBeenCalledTimes(2);
    now.mockRestore();
  });

  it.each([
    ['too many requests', { status: 429 }, /wait a minute.*No new email was sent/],
    ['no network', { name: 'AuthRetryableFetchError', status: 0 }, /^No email was sent\. Check your connection/],
    ['a server refusal', { status: 400 }, /^No email was sent\. Try again later/],
  ])('says no email was sent after %s, and lets the user try again', async (_name, error, message) => {
    resend().mockResolvedValue({ error });
    const { result } = await start();
    const answer = await result.current.resendConfirmation('sam@mail.org');
    expect(answer.error?.message).toMatch(message);
    resend().mockResolvedValue({ error: null });
    await expect(result.current.resendConfirmation('sam@mail.org')).resolves.toEqual({ error: null });
  });

  it('says no email was sent when the request throws', async () => {
    resend().mockRejectedValue(new Error('storage'));
    const { result } = await start();
    const answer = await result.current.resendConfirmation('sam@mail.org');
    expect(answer.error?.message).toMatch(/^No email was sent/);
  });
});
