import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Text } from '../components/AppText';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useUserActions, useUserSelector } from '../context/UserContext';
import AuthNavigator from './AuthNavigator';
import AppNavigator from './AppNavigator';
import OnboardingNavigator from './OnboardingNavigator';
import NewPasswordScreen from '../screens/NewPasswordScreen';
import EmptyState from '../components/EmptyState';
import LogoLoader from '../components/LogoLoader';

export default function RootNavigator() {
  const { session, loading, profile, profileStatus, retryProfile, resettingPassword } = useAuth();
  const accountDataStatus = useUserSelector((values) => values.accountDataStatus);
  const { retryAccountData } = useUserActions();
  const { colors } = useTheme();

  // A reset link signs the user in, but the app waits for the new password.
  if (!loading && session != null && resettingPassword) {
    return <NewPasswordScreen />;
  }

  // With a session, wait for the profile too, so a returning user never sees a flash of onboarding.
  // Also wait for the saved items, so a tap cannot be lost before they load.
  if (loading || (session != null && (profileStatus === 'loading' || accountDataStatus === 'loading'))) {
    return (
      <View style={[styles.loading, { backgroundColor: colors.background }]}>
        {/* The caption hangs below, so the "m" stays centered, where the splash screen had it. */}
        <View>
          <LogoLoader />
          <Text style={[styles.loadingText, { color: colors.textSecondary }]}>Loading…</Text>
        </View>
      </View>
    );
  }

  if (session == null) {
    return <AuthNavigator />;
  }

  // The profile may already be onboarded, so a failed load must not fall through to onboarding.
  if (profileStatus === 'error') {
    return (
      <View style={[styles.loading, { backgroundColor: colors.background }]}>
        <EmptyState
          icon="cloud-offline-outline"
          title="Could not load your profile"
          hint="Check your connection and try again."
          actionLabel="Retry"
          onAction={retryProfile}
        />
      </View>
    );
  }

  if (accountDataStatus === 'error') {
    return (
      <View style={[styles.loading, { backgroundColor: colors.background }]}>
        <EmptyState
          icon="alert-circle-outline"
          title="Could not load your saved items"
          hint="Try again. If it keeps failing, close the app and open it again."
          actionLabel="Retry"
          onAction={retryAccountData}
        />
      </View>
    );
  }

  // A missing profile row cannot be saved to, so it goes to the app as before.
  if (profile != null && !profile.onboarded_at) {
    return <OnboardingNavigator />;
  }

  return <AppNavigator />;
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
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
