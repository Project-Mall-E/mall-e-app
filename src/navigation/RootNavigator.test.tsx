import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
import RootNavigator from './RootNavigator';
import { ThemeProvider } from '../context/ThemeContext';

const mockAuth = jest.fn();
// jest.mock factories may only use names that start with "mock".
function mockStub(label: string) {
  const { createElement } = jest.requireActual('react');
  const { Text } = jest.requireActual('react-native');
  const Stub = () => createElement(Text, null, label);
  Stub.displayName = `Stub(${label})`;
  return { __esModule: true, default: Stub };
}
jest.mock('../context/AuthContext', () => ({ useAuth: () => mockAuth() }));
const mockUser = jest.fn();
jest.mock('../context/UserContext', () => ({
  useUserSelector: (select: (values: unknown) => unknown) => select(mockUser()),
  useUserActions: () => mockUser(),
}));
jest.mock('./AppNavigator', () => mockStub('APP_NAV'));
jest.mock('./OnboardingNavigator', () => mockStub('ONBOARDING_NAV'));

const retryProfile = jest.fn();
const retryAccountData = jest.fn();
const auth = (over: object) => ({
  session: { user: { id: 'u1' } },
  loading: false,
  profile: { id: 'u1', onboarded_at: null },
  profileStatus: 'ready',
  retryProfile,
  ...over,
});
const renderRoot = () => render(<RootNavigator />, { wrapper: ThemeProvider });

describe('RootNavigator gate', () => {
  beforeEach(() => mockUser.mockReturnValue({ accountDataStatus: 'ready', retryAccountData }));

  it('waits for the saved items before showing the app or onboarding', async () => {
    mockUser.mockReturnValue({ accountDataStatus: 'loading', retryAccountData });
    mockAuth.mockReturnValue(auth({}));
    await renderRoot();
    expect(screen.getByText('Loading…')).toBeTruthy();
    expect(screen.queryByText('ONBOARDING_NAV')).toBeNull();
  });
  it('shows an error with Retry when the saved items fail to load', async () => {
    mockUser.mockReturnValue({ accountDataStatus: 'error', retryAccountData });
    mockAuth.mockReturnValue(auth({}));
    await renderRoot();
    expect(screen.getByText('Could not load your saved items')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Retry'));
    expect(retryAccountData).toHaveBeenCalledTimes(1);
  });
  it('shows the loading screen while the profile loads, never onboarding', async () => {
    mockAuth.mockReturnValue(auth({ profile: null, profileStatus: 'loading' }));
    await renderRoot();
    expect(screen.getByText('Loading…')).toBeTruthy();
    expect(screen.queryByText('ONBOARDING_NAV')).toBeNull();
  });
  it('shows the Mall-E bag, not a spinner, while loading', async () => {
    mockAuth.mockReturnValue(auth({ session: null, loading: true }));
    await renderRoot();
    expect(screen.getByLabelText('Loading Mall-E')).toBeTruthy();
    expect(screen.getByText('Loading…')).toBeTruthy();
    expect(screen.container.queryAll((node) => node.type === 'ActivityIndicator')).toHaveLength(0);
  });
  it('shows onboarding when onboarded_at is null', async () => {
    mockAuth.mockReturnValue(auth({}));
    await renderRoot();
    expect(screen.getByText('ONBOARDING_NAV')).toBeTruthy();
  });
  it('shows the app when onboarded_at is set', async () => {
    mockAuth.mockReturnValue(auth({ profile: { id: 'u1', onboarded_at: '2026-12-01T00:00:00Z' } }));
    await renderRoot();
    expect(screen.getByText('APP_NAV')).toBeTruthy();
  });
  it('shows an error with Retry when the profile fails to load, not onboarding', async () => {
    mockAuth.mockReturnValue(auth({ profile: null, profileStatus: 'error' }));
    await renderRoot();
    expect(screen.getByText('Could not load your profile')).toBeTruthy();
    expect(screen.queryByText('ONBOARDING_NAV')).toBeNull();
    await fireEvent.press(screen.getByLabelText('Retry'));
    expect(retryProfile).toHaveBeenCalledTimes(1);
  });
  it('shows the app without a session', async () => {
    mockAuth.mockReturnValue(auth({ session: null, profile: null }));
    await renderRoot();
    expect(screen.getByText('APP_NAV')).toBeTruthy();
  });
  it.each([
    ['the profile loads', { profile: null, profileStatus: 'loading' }],
    ['the profile fails', { profile: null, profileStatus: 'error' }],
    ['a new account has no setup yet', {}],
  ])('keeps the app in place after a sign-in from it, while %s', async (_name, after) => {
    mockAuth.mockReturnValue(auth({ session: null, profile: null }));
    const view = await renderRoot();
    mockAuth.mockReturnValue(auth(after));
    await view.rerender(<RootNavigator />);
    expect(screen.getByText('APP_NAV')).toBeTruthy();
  });
  it('asks for the new password after a reset link, also from the signed-out app', async () => {
    mockAuth.mockReturnValue(auth({ session: null, profile: null }));
    const view = await renderRoot();
    mockAuth.mockReturnValue(auth({ resettingPassword: true, user: { id: 'u1' } }));
    await view.rerender(<RootNavigator />);
    expect(screen.queryByText('APP_NAV')).toBeNull();
  });
});
