import React, { useEffect, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth } from '../context/AuthContext';
import { validateEmail } from '../lib/emailValidation';
import { MIN_PASSWORD_LENGTH } from '../lib/passwordValidation';
import { usernameError } from '../lib/username';
import AuthLayout from '../components/AuthLayout';
import { TextField } from '../components/Form';
import type { AuthStackParamList } from '../types';

type NavigationProp = NativeStackNavigationProp<AuthStackParamList>;

const MAX_NAME_LENGTH = 100;

export default function SignUpScreen() {
  const navigation = useNavigation<NavigationProp>();
  const { signUp, linkFailed } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [emailSent, setEmailSent] = useState(false);

  // Sign in is where a failed email link is explained and where the password goes.
  useEffect(() => {
    if (linkFailed) navigation.popTo('SignIn');
  }, [linkFailed, navigation]);

  // An error describes the last try, so it goes once the user changes a field or leaves.
  const clearingError = (setValue: (value: string) => void) => (value: string) => {
    setValue(value);
    setError(null);
  };

  const handleSignUp = async () => {
    setError(null);
    const trimmedEmail = email.trim();
    const emailError = validateEmail(trimmedEmail);
    if (emailError) {
      setError(emailError);
      return;
    }
    if (!password) {
      setError('Please enter a password.');
      return;
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }
    const badUsername = usernameError(username);
    if (badUsername) {
      setError(badUsername);
      return;
    }
    if (firstName.length > MAX_NAME_LENGTH || lastName.length > MAX_NAME_LENGTH) {
      setError('First and last name must be 100 characters or less.');
      return;
    }
    setLoading(true);
    const { error: err } = await signUp({
      email: trimmedEmail,
      password,
      username: username.trim(),
      firstName: firstName.trim(),
      lastName: lastName.trim(),
    });
    setLoading(false);
    if (err) {
      setError(err.message ?? 'Sign up failed.');
      return;
    }
    setEmailSent(true);
  };

  const goToSignIn = () => {
    setError(null);
    navigation.navigate('SignIn');
  };

  if (emailSent) {
    return (
      <AuthLayout
        title="Check your email"
        subtitle={`We sent a confirmation link to ${email.trim()}. Open the link to activate your account, then return here to sign in.`}
        buttonLabel="Back to Sign in"
        onSubmit={goToSignIn}
      />
    );
  }

  return (
    <AuthLayout
      title="Create account"
      subtitle="Sign up with email and a few details"
      error={error}
      buttonLabel="Sign up"
      onSubmit={handleSignUp}
      loading={loading}
      link={{ question: 'Already have an account?', action: 'Sign in', onPress: goToSignIn }}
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
        placeholder={`Password (min ${MIN_PASSWORD_LENGTH} characters)`}
        value={password}
        onChangeText={clearingError(setPassword)}
        autoCapitalize="none"
        autoCorrect={false}
        editable={!loading}
      />
      <TextField
        placeholder="Username"
        value={username}
        onChangeText={clearingError(setUsername)}
        autoCapitalize="none"
        editable={!loading}
      />
      <TextField placeholder="First name" value={firstName} onChangeText={clearingError(setFirstName)} editable={!loading} />
      <TextField placeholder="Last name" value={lastName} onChangeText={clearingError(setLastName)} editable={!loading} />
    </AuthLayout>
  );
}
