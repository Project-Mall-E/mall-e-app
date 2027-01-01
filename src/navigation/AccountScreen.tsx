// Sign in, sign up and what follows them, on top of the signed-out app. It closes itself once the
// account is ready, which leaves the user where they were.
import React, { useEffect, useRef } from 'react';
import { useNavigation, usePreventRemove, useRoute, type RouteProp } from '@react-navigation/native';
import { useAccountRequest } from '../context/AccountRequestContext';
import { useAuth } from '../context/AuthContext';
import { CloseAccountScreen } from '../context/CloseAccountScreenContext';
import { useAccountGate } from '../hooks/useAccountGate';
import AccountGateView from './AccountGateView';
import AuthNavigator from './AuthNavigator';
import type { RootStackParamList } from '../types';

export default function AccountScreen() {
  const navigation = useNavigation();
  const route = useRoute<RouteProp<RootStackParamList, 'Account'>>();
  const gate = useAccountGate();
  const { setPending } = useAccountRequest();
  const { clearLinkError } = useAuth();

  // A signed-in account that is not ready must not get back to the app behind it.
  usePreventRemove(gate !== 'signedOut' && gate !== 'ready', () => {});

  useEffect(() => {
    if (gate === 'ready') navigation.goBack();
  }, [gate, navigation]);

  // Closed without signing in: the action the user started is dropped, and so is a failed link,
  // so that the next one opens this screen again.
  const gateRef = useRef(gate);
  gateRef.current = gate;
  useEffect(
    () => () => {
      if (gateRef.current !== 'signedOut') return;
      setPending(null);
      clearLinkError();
    },
    [setPending, clearLinkError]
  );

  if (gate === 'signedOut') {
    return (
      <CloseAccountScreen.Provider value={() => navigation.goBack()}>
        <AuthNavigator initialScreen={route.params?.start} />
      </CloseAccountScreen.Provider>
    );
  }
  // The frame before it closes.
  return <AccountGateView gate={gate === 'ready' ? 'loading' : gate} />;
}
