import React, { useCallback, useState } from 'react';
import { BackHandler, Pressable, StyleSheet } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth } from '../context/AuthContext';
import { validateEmail } from '../lib/emailValidation';
import type { LinkFailure } from '../lib/authRedirect';
import AuthLayout from '../components/AuthLayout';
import { TextField } from '../components/Form';
import { Text } from '../components/AppText';
import { useTheme } from '../context/ThemeContext';
import type { AuthStackParamList } from '../types';

type NavigationProp = NativeStackNavigationProp<AuthStackParamList>;

// Lower than the rule for new passwords on purpose: accounts made under the old
// 6-character rule must still be able to sign in.
const MIN_SIGN_IN_PASSWORD_LENGTH = 6;

const LINK_FAILURE_MESSAGES: Record<LinkFailure, string> = {
  expired: 'That email link has expired or was already used.',
  other_phone:
    'This phone could not finish the sign-in from that link. It may have been asked for on another phone, or already used. Your email address may be confirmed already.',
  offline: 'The app could not reach the server to finish the sign-in. Check your connection.',
  invalid: 'That email link is not valid.',
};

const LINK_FAILURE_NEXT_STEP = 'You can send a new confirmation email, or sign in with your password.';
const RESET_FAILURE_NEXT_STEP = 'You can ask for a new password reset link, or sign in with your password.';

export default function SignInScreen() {
  const navigation = useNavigation<NavigationProp>();
  const {
    signIn,
    sendMagicLink,
    resendConfirmation,
    requestPasswordReset,
    resetAsked,
    linkError,
    clearLinkError,
  } = useAuth();
  const { colors } = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [sendingLink, setSendingLink] = useState(false);
  const [linkSentTo, setLinkSentTo] = useState<string | null>(null);

  const [confirmationSentTo, setConfirmationSentTo] = useState<string | null>(null);

  const [forgot, setForgot] = useState(false);
  const [resetSentTo, setResetSentTo] = useState<string | null>(null);

  const [shownLinkError, setShownLinkError] = useState(linkError);

  // A link that failed replaces whatever this screen showed before, its error too.
  if (linkError !== shownLinkError) {
    setShownLinkError(linkError);
    if (linkError) {
      setError(null);
      setLinkSentTo(null);
      setConfirmationSentTo(null);
      setForgot(false);
      setResetSentTo(null);
    }
  }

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

  const handleMagicLink = async () => {
    setError(null);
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

  const handleResend = async () => {
    setError(null);
    const trimmedEmail = email.trim();
    const emailError = validateEmail(trimmedEmail);
    if (emailError) {
      setError(emailError);
      return;
    }
    setSendingLink(true);
    const { error: err } = await resendConfirmation(trimmedEmail);
    setSendingLink(false);
    if (err) {
      setError(err.message);
      return;
    }
    clearLinkError();
    setConfirmationSentTo(trimmedEmail);
  };

  const handleReset = async () => {
    setError(null);
    const trimmedEmail = email.trim();
    const emailError = validateEmail(trimmedEmail);
    if (emailError) {
      setError(emailError);
      return;
    }
    setSendingLink(true);
    const { error: err } = await requestPasswordReset(trimmedEmail);
    setSendingLink(false);
    if (err) {
      setError(err.message);
      return;
    }
    clearLinkError();
    setForgot(false);
    setResetSentTo(trimmedEmail);
  };

  const openForgot = () => {
    setError(null);
    clearLinkError();
    setForgot(true);
  };

  const closeForgot = () => {
    setError(null);
    setForgot(false);
  };

  const leaveLinkError = () => {
    setError(null);
    clearLinkError();
  };

  // These views are not screens of the navigator, so Android Back would leave the app from them.
  const awayFromForm = Boolean(linkError || forgot || resetSentTo || confirmationSentTo || linkSentTo);

  useFocusEffect(
    useCallback(() => {
      if (!awayFromForm) return;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        // The buttons that leave these views are off while an email is sending, so Back waits too.
        if (sendingLink) return true;
        setError(null);
        clearLinkError();
        setForgot(false);
        setResetSentTo(null);
        setConfirmationSentTo(null);
        setLinkSentTo(null);
        return true;
      });
      return () => sub.remove();
    }, [awayFromForm, sendingLink, clearLinkError]),
  );

  const goToSignUp = () => {
    setError(null);
    navigation.navigate('SignUp');
  };

  const emailField = (
    <TextField
      placeholder="Email"
      value={email}
      onChangeText={clearingError(setEmail)}
      autoCapitalize="none"
      autoCorrect={false}
      keyboardType="email-address"
      editable={!loading && !sendingLink}
    />
  );

  // The app cannot read from a failed link which email it was, so both can be asked for again.
  if (linkError && resetAsked) {
    return (
      <AuthLayout
        title="That link did not work"
        subtitle={`${LINK_FAILURE_MESSAGES[linkError]} ${RESET_FAILURE_NEXT_STEP}`}
        error={error}
        buttonLabel="Send new reset link"
        onSubmit={handleReset}
        loading={sendingLink}
        secondary={{ label: 'Sign in with password', onPress: leaveLinkError }}
        link={{ question: 'Was it a confirmation email?', action: 'Send a new one', onPress: handleResend }}
      >
        {emailField}
      </AuthLayout>
    );
  }

  if (linkError) {
    return (
      <AuthLayout
        title="That link did not work"
        subtitle={`${LINK_FAILURE_MESSAGES[linkError]} ${LINK_FAILURE_NEXT_STEP}`}
        error={error}
        buttonLabel="Send new confirmation email"
        onSubmit={handleResend}
        loading={sendingLink}
        secondary={{ label: 'Sign in with password', onPress: leaveLinkError }}
        link={{ question: 'Was it a password reset?', action: 'Get a new link', onPress: openForgot }}
      >
        {emailField}
      </AuthLayout>
    );
  }

  if (forgot) {
    return (
      <AuthLayout
        title="Reset your password"
        subtitle="Enter your email address and we will send you a link to choose a new password."
        error={error}
        buttonLabel="Send reset link"
        onSubmit={handleReset}
        loading={sendingLink}
        secondary={{ label: 'Back to Sign in', onPress: closeForgot }}
      >
        {emailField}
      </AuthLayout>
    );
  }

  if (resetSentTo) {
    return (
      <AuthLayout
        title="Check your email"
        subtitle={`If there is an account for ${resetSentTo}, we sent it a password reset link. Open the link on this phone.`}
        buttonLabel="Back to Sign in"
        onSubmit={() => setResetSentTo(null)}
      />
    );
  }

  if (confirmationSentTo) {
    return (
      <AuthLayout
        title="Check your email"
        subtitle={`If ${confirmationSentTo} is waiting to be confirmed, we sent it a new confirmation email. Open the link on this phone. If you already confirmed it, no email is sent: sign in with your password.`}
        buttonLabel="Back to Sign in"
        onSubmit={() => setConfirmationSentTo(null)}
      />
    );
  }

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
      error={error}
      buttonLabel="Sign in"
      onSubmit={handleSignIn}
      loading={loading}
      disabled={sendingLink}
      secondary={{ label: sendingLink ? 'Sending link…' : 'Email me a sign-in link', onPress: handleMagicLink }}
      link={{ question: "Don't have an account?", action: 'Sign up', onPress: goToSignUp }}
    >
      {emailField}
      <TextField
        password
        placeholder="Password"
        value={password}
        onChangeText={clearingError(setPassword)}
        autoCapitalize="none"
        autoCorrect={false}
        editable={!loading && !sendingLink}
      />
      <Pressable
        style={({ pressed }) => [styles.forgot, pressed && styles.pressed]}
        onPress={openForgot}
        disabled={loading || sendingLink}
        accessibilityRole="link"
      >
        <Text style={[styles.forgotText, { color: colors.primary }]}>Forgot password?</Text>
      </Pressable>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  forgot: { alignSelf: 'flex-end', minHeight: 48, justifyContent: 'center', paddingHorizontal: 4 },
  forgotText: { fontSize: 15, fontWeight: '600' },
  pressed: { opacity: 0.7 },
});
