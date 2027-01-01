import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useAccountGate } from '../hooks/useAccountGate';
import AccountGateView from './AccountGateView';
import AppNavigator from './AppNavigator';
import NewPasswordScreen from '../screens/NewPasswordScreen';

export default function RootNavigator() {
  const { session, loading, resettingPassword } = useAuth();
  const gate = useAccountGate();
  // True from the signed-out app until the account is ready, so the app stays in place while the
  // user signs in. The account screen on top of it then shows what is still missing.
  const [browsing, setBrowsing] = useState(false);
  if (gate === 'signedOut' && !browsing) setBrowsing(true);
  if (gate === 'ready' && browsing) setBrowsing(false);

  // A reset link signs the user in, but the app waits for the new password.
  if (!loading && session != null && resettingPassword) {
    return <NewPasswordScreen />;
  }

  if (gate === 'signedOut' || gate === 'ready' || (browsing && session != null)) {
    return <AppNavigator />;
  }

  return <AccountGateView gate={gate} />;
}
