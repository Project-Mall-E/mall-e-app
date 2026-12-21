import React from 'react';
import { View, Text, ActivityIndicator, StyleSheet } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import AuthNavigator from './AuthNavigator';
import AppNavigator from './AppNavigator';
import OnboardingNavigator from './OnboardingNavigator';
import EmptyState from '../components/EmptyState';

export default function RootNavigator() {
  const { session, loading, profile, profileStatus, retryProfile } = useAuth();
  const { colors } = useTheme();

  // With a session, wait for the profile too, so a returning user never sees a flash of onboarding.
  if (loading || (session != null && profileStatus === 'loading')) {
    return (
      <View style={[styles.loading, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.tabActive} />
        <Text style={[styles.loadingText, { color: colors.textSecondary }]}>Loading…</Text>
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
    gap: 12,
  },
  loadingText: {
    fontSize: 16,
  },
});
