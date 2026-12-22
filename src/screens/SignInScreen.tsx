import React, { useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth } from '../context/AuthContext';
import AuthLayout from '../components/AuthLayout';
import { TextField } from '../components/Form';
import type { AuthStackParamList } from '../types';

type NavigationProp = NativeStackNavigationProp<AuthStackParamList>;

// Lower than the rule for new passwords on purpose: accounts made under the old
// 6-character rule must still be able to sign in.
const MIN_SIGN_IN_PASSWORD_LENGTH = 6;

export default function SignInScreen() {
  const navigation = useNavigation<NavigationProp>();
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // An error describes the last try, so it goes once the user changes a field or leaves.
  const clearingError = (setValue: (value: string) => void) => (value: string) => {
    setValue(value);
    setError(null);
  };

  const handleSignIn = async () => {
    setError(null);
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

  const goToSignUp = () => {
    setError(null);
    navigation.navigate('SignUp');
  };

  return (
    <AuthLayout
      title="Welcome back"
      error={error}
      buttonLabel="Sign in"
      onSubmit={handleSignIn}
      loading={loading}
      link={{ question: "Don't have an account?", action: 'Sign up', onPress: goToSignUp }}
    >
      <TextField
        placeholder="Email"
        value={email}
        onChangeText={clearingError(setEmail)}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        editable={!loading}
      />
      <TextField
        password
        placeholder="Password"
        value={password}
        onChangeText={clearingError(setPassword)}
        autoCapitalize="none"
        autoCorrect={false}
        editable={!loading}
      />
    </AuthLayout>
  );
}
