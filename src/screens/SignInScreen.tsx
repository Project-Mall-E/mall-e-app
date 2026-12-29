import React, { useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth } from '../context/AuthContext';
import { validateEmail } from '../lib/emailValidation';
import AuthLayout from '../components/AuthLayout';
import { TextField } from '../components/Form';
import type { AuthStackParamList } from '../types';

type NavigationProp = NativeStackNavigationProp<AuthStackParamList>;

// Lower than the rule for new passwords on purpose: accounts made under the old
// 6-character rule must still be able to sign in.
const MIN_SIGN_IN_PASSWORD_LENGTH = 6;

const LINK_FAILED_MESSAGE =
  'That email link did not sign you in. It may have expired or been requested on another phone. Sign in with your password, or ask for a new link.';

export default function SignInScreen() {
  const navigation = useNavigation<NavigationProp>();
  const { signIn, sendMagicLink, linkFailed, clearLinkError } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [sendingLink, setSendingLink] = useState(false);
  const [linkSentTo, setLinkSentTo] = useState<string | null>(null);

  // A link that failed brings the form back, with the password sign-in.
  if (linkFailed && linkSentTo) setLinkSentTo(null);

  const clearErrors = () => {
    setError(null);
    clearLinkError();
  };

  // An error describes the last try, so it goes once the user changes a field or leaves.
  const clearingError = (setValue: (value: string) => void) => (value: string) => {
    setValue(value);
    clearErrors();
  };

  const handleSignIn = async () => {
    clearErrors();
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError('Please enter your email.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }
    if (password.length < MIN_SIGN_IN_PASSWORD_LENGTH) {
      setError(`Password must be at least ${MIN_SIGN_IN_PASSWORD_LENGTH} characters.`);
      return;
    }
    setLoading(true);
    const { error: err } = await signIn(trimmedEmail, password);
    setLoading(false);
    if (err) {
      setError(err.message ?? 'Sign in failed.');
      return;
    }
  };

  const handleMagicLink = async () => {
    clearErrors();
    const trimmedEmail = email.trim();
    const emailError = validateEmail(trimmedEmail);
    if (emailError) {
      setError(emailError);
      return;
    }
    setSendingLink(true);
    const { error: err } = await sendMagicLink(trimmedEmail);
    setSendingLink(false);
    if (err) {
      setError(err.message);
      return;
    }
    setLinkSentTo(trimmedEmail);
  };

  const goToSignUp = () => {
    clearErrors();
    navigation.navigate('SignUp');
  };

  if (linkSentTo) {
    return (
      <AuthLayout
        title="Check your email"
        subtitle={`If there is an account for ${linkSentTo}, we sent it a sign-in link. Open the link on this phone.`}
        buttonLabel="Back to Sign in"
        onSubmit={() => setLinkSentTo(null)}
      />
    );
  }

  return (
    <AuthLayout
      title="Welcome back"
      error={error ?? (linkFailed ? LINK_FAILED_MESSAGE : null)}
      buttonLabel="Sign in"
      onSubmit={handleSignIn}
      loading={loading}
      disabled={sendingLink}
      secondary={{ label: sendingLink ? 'Sending link…' : 'Email me a sign-in link', onPress: handleMagicLink }}
      link={{ question: "Don't have an account?", action: 'Sign up', onPress: goToSignUp }}
    >
      <TextField
        placeholder="Email"
        value={email}
        onChangeText={clearingError(setEmail)}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        editable={!loading && !sendingLink}
      />
      <TextField
        password
        placeholder="Password"
        value={password}
        onChangeText={clearingError(setPassword)}
        autoCapitalize="none"
        autoCorrect={false}
        editable={!loading && !sendingLink}
      />
    </AuthLayout>
  );
}
