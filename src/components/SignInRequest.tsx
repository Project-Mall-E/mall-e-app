// The one request to sign in. It names the benefit and can always be closed.
import React from 'react';
import { StyleSheet } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text } from './AppText';
import { Dialog } from './Dialog';
import { PrimaryButton, SecondaryButton } from './Form';
import { useAccountRequest } from '../context/AccountRequestContext';
import { useTheme } from '../context/ThemeContext';
import { accountReason } from '../utils/accountMessages';
import type { RootStackParamList } from '../types';

export default function SignInRequest() {
  const { asked, accept, dismiss } = useAccountRequest();
  const { colors } = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  if (!asked) return null;

  const open = (start: 'SignIn' | 'SignUp') => {
    accept();
    navigation.navigate('Account', { start });
  };

  return (
    <Dialog visible title="Sign in to continue" onRequestClose={dismiss} backdropLabel="Close sign-in request">
      <Text style={[styles.reason, { color: colors.text }]}>{accountReason(asked)}</Text>
      <PrimaryButton label="Create account" onPress={() => open('SignUp')} />
      <SecondaryButton label="Sign in" onPress={() => open('SignIn')} />
      <SecondaryButton label="Not now" onPress={dismiss} />
    </Dialog>
  );
}

const styles = StyleSheet.create({
  reason: { fontSize: 16, lineHeight: 22, marginBottom: 4 },
});
