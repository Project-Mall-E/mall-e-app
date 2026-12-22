import React, { useState } from 'react';
import {
  View,
  Pressable,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { Text, TextInput } from '../components/AppText';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import Logo from '../components/Logo';
import type { AuthStackParamList } from '../types';

type NavigationProp = NativeStackNavigationProp<AuthStackParamList>;

// Lower than the rule for new passwords on purpose: accounts made under the old
// 6-character rule must still be able to sign in.
const MIN_SIGN_IN_PASSWORD_LENGTH = 6;
const LOGO_HEIGHT = 52;
const FIELD_HEIGHT = 52;

export default function SignInScreen() {
  const navigation = useNavigation<NavigationProp>();
  const { signIn } = useAuth();
  const { colors } = useTheme();
  const s = makeStyles(colors);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [focused, setFocused] = useState<'email' | 'password' | null>(null);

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

  return (
    <SafeAreaView style={s.container} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={s.keyboardView}
      >
        <ScrollView
          contentContainerStyle={s.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={s.hero}>
            <Logo variant="wordmark" height={LOGO_HEIGHT} />
            <Text style={s.welcome}>Welcome back</Text>
          </View>

          <View style={s.form}>
            {error ? (
              <View style={s.errorBox}>
                <Text style={s.errorText}>{error}</Text>
              </View>
            ) : null}

            <TextInput
              style={[s.input, focused === 'email' && s.inputFocused]}
              placeholder="Email"
              placeholderTextColor={colors.textTertiary}
              value={email}
              onChangeText={setEmail}
              onFocus={() => setFocused('email')}
              onBlur={() => setFocused(null)}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              editable={!loading}
            />
            <View style={[s.passwordRow, focused === 'password' && s.inputFocused]}>
              <TextInput
                style={s.passwordInput}
                placeholder="Password"
                placeholderTextColor={colors.textTertiary}
                value={password}
                onChangeText={setPassword}
                onFocus={() => setFocused('password')}
                onBlur={() => setFocused(null)}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
                editable={!loading}
              />
              <Pressable
                style={({ pressed }) => [s.toggle, pressed && s.pressed]}
                onPress={() => setShowPassword((v) => !v)}
                accessibilityRole="button"
                accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
              >
                <Ionicons
                  name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={22}
                  color={colors.textSecondary}
                />
              </Pressable>
            </View>

            <Pressable
              style={({ pressed }) => [s.button, loading && s.buttonDisabled, pressed && s.pressed]}
              onPress={handleSignIn}
              disabled={loading}
              accessibilityRole="button"
              accessibilityState={{ disabled: loading }}
            >
              {loading ? (
                <ActivityIndicator color={colors.primaryText} />
              ) : (
                <Text style={s.buttonText}>Sign in</Text>
              )}
            </Pressable>
          </View>

          <View style={s.footer}>
            <Pressable
              style={({ pressed }) => [s.linkButton, pressed && s.pressed]}
              onPress={() => navigation.navigate('SignUp')}
              disabled={loading}
              accessibilityRole="link"
            >
              <Text style={s.linkText}>
                Don&apos;t have an account? <Text style={s.linkTextBold}>Sign up</Text>
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const makeStyles = (colors: ReturnType<typeof import('../context/ThemeContext').useTheme>['colors']) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    keyboardView: { flex: 1 },
    scroll: { flexGrow: 1, paddingHorizontal: 24 },
    hero: { alignItems: 'center', paddingTop: 56, paddingBottom: 40, gap: 16 },
    welcome: { fontSize: 17, color: colors.textSecondary },
    form: { gap: 12 },
    errorBox: {
      backgroundColor: colors.errorBg,
      padding: 12,
      borderRadius: 12,
      borderCurve: 'continuous',
    },
    errorText: { color: colors.error, fontSize: 14 },
    input: {
      height: FIELD_HEIGHT,
      backgroundColor: colors.inputBg,
      paddingHorizontal: 18,
      borderRadius: FIELD_HEIGHT / 2,
      borderCurve: 'continuous',
      borderWidth: 1.5,
      borderColor: 'transparent',
      fontSize: 16,
      color: colors.inputText,
    },
    inputFocused: { borderColor: colors.tabActive },
    passwordRow: {
      height: FIELD_HEIGHT,
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.inputBg,
      borderRadius: FIELD_HEIGHT / 2,
      borderCurve: 'continuous',
      borderWidth: 1.5,
      borderColor: 'transparent',
    },
    passwordInput: { flex: 1, height: '100%', paddingLeft: 18, fontSize: 16, color: colors.inputText },
    toggle: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
    button: {
      height: FIELD_HEIGHT,
      backgroundColor: colors.tabActive,
      borderRadius: FIELD_HEIGHT / 2,
      borderCurve: 'continuous',
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 8,
    },
    buttonDisabled: { opacity: 0.6 },
    buttonText: { color: colors.primaryText, fontSize: 17, fontWeight: '600' },
    pressed: { opacity: 0.7 },
    footer: {
      flexGrow: 1,
      justifyContent: 'flex-end',
      marginTop: 24,
    },
    linkButton: {
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: 48,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border,
    },
    linkText: { color: colors.textSecondary, fontSize: 15 },
    linkTextBold: { color: colors.tabActive, fontWeight: '600' },
  });
