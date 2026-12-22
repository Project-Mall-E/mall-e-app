import React, { useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth } from '../context/AuthContext';
import { validateEmail } from '../lib/emailValidation';
import { MIN_PASSWORD_LENGTH } from '../lib/passwordValidation';
import AuthLayout from '../components/AuthLayout';
import { TextField } from '../components/Form';
import type { AuthStackParamList } from '../types';

type NavigationProp = NativeStackNavigationProp<AuthStackParamList>;

const MAX_USERNAME_LENGTH = 50;
const MAX_NAME_LENGTH = 100;

export default function SignUpScreen() {
  const navigation = useNavigation<NavigationProp>();
  const { signUp } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [emailSent, setEmailSent] = useState(false);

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
    if (username.length > MAX_USERNAME_LENGTH) {
      setError(`Username must be ${MAX_USERNAME_LENGTH} characters or less.`);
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

  const goToSignIn = () => navigation.navigate('SignIn');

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
        onChangeText={setEmail}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        editable={!loading}
      />
      <TextField
        password
        placeholder={`Password (min ${MIN_PASSWORD_LENGTH} characters)`}
        value={password}
        onChangeText={setPassword}
        autoCapitalize="none"
        autoCorrect={false}
        editable={!loading}
      />
      <TextField
        placeholder="Username"
        value={username}
        onChangeText={setUsername}
        autoCapitalize="none"
        editable={!loading}
      />
      <TextField placeholder="First name" value={firstName} onChangeText={setFirstName} editable={!loading} />
      <TextField placeholder="Last name" value={lastName} onChangeText={setLastName} editable={!loading} />
    </AuthLayout>
  );
}
