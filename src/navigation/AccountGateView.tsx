// The screens between sign-in and the app: loading, the two load errors and the first-run setup.
import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Text } from '../components/AppText';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useUserActions } from '../context/UserContext';
import type { AccountGate } from '../hooks/useAccountGate';
import OnboardingNavigator from './OnboardingNavigator';
import EmptyState from '../components/EmptyState';
import LogoLoader from '../components/LogoLoader';

export default function AccountGateView({ gate }: { gate: Exclude<AccountGate, 'signedOut' | 'ready'> }) {
  const { retryProfile } = useAuth();
  const { retryAccountData } = useUserActions();
  const { colors } = useTheme();

  if (gate === 'onboarding') return <OnboardingNavigator />;

  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      {gate === 'loading' ? (
        // The caption hangs below, so the "m" stays centered, where the splash screen had it.
        <View>
          <LogoLoader />
          <Text style={[styles.loadingText, { color: colors.textSecondary }]}>Loading…</Text>
        </View>
      ) : gate === 'profileError' ? (
        <EmptyState
          icon="cloud-offline-outline"
          title="Could not load your profile"
          hint="Check your connection and try again."
          actionLabel="Retry"
          onAction={retryProfile}
        />
      ) : (
        <EmptyState
          icon="alert-circle-outline"
          title="Could not load your saved items"
          hint="Try again. If it keeps failing, close the app and open it again."
          actionLabel="Retry"
          onAction={retryAccountData}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: {
    position: 'absolute',
    top: '100%',
    left: -40,
    right: -40,
    marginTop: 12,
    textAlign: 'center',
    fontSize: 16,
  },
});
