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
