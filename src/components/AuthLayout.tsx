// The one layout of the signed-out screens: the wordmark, a heading and the fields scroll;
// the error and the main button stay above the keyboard. The link to the other screen
// sits under the button, and scrolls with the fields while the keyboard is open.
import React, { useContext } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Text } from './AppText';
import { CloseAccountScreen } from '../context/CloseAccountScreenContext';
import Logo from './Logo';
import KeyboardView, { useKeyboardOpen } from './KeyboardView';
import { ErrorBox, PrimaryButton, SecondaryButton } from './Form';
import { useTheme } from '../context/ThemeContext';

/** Large enough for the highlights in the letters to show. */
const LOGO_HEIGHT = 68;

type Props = {
  title: string;
  subtitle?: string;
  /** The form fields. */
  children?: React.ReactNode;
  error?: string | null;
  buttonLabel: string;
  onSubmit: () => void;
  loading?: boolean;
  /** A second way to do the same thing, under the main button. */
  secondary?: { label: string; onPress: () => void };
  /** Blocks every button and the link while another action runs. */
  disabled?: boolean;
  link?: { question: string; action: string; onPress: () => void };
};

export default function AuthLayout({ title, subtitle, children, error, buttonLabel, onSubmit, loading, secondary, disabled, link }: Props) {
  const { colors } = useTheme();
  const keyboardOpen = useKeyboardOpen();
  const close = useContext(CloseAccountScreen);
  const accountLink = link ? (
    <Pressable
      style={({ pressed }) => [styles.link, pressed && styles.pressed]}
      onPress={link.onPress}
      disabled={loading || disabled}
      accessibilityRole="link"
    >
      <Text style={[styles.linkText, { color: colors.textSecondary }]}>
        {link.question} <Text style={[styles.linkAction, { color: colors.primary }]}>{link.action}</Text>
      </Text>
    </Pressable>
  ) : null;

  return (
    <KeyboardView style={[styles.fill, { backgroundColor: colors.background }]}>
      <SafeAreaView style={styles.fill} edges={['top', 'bottom']}>
        {close ? (
          <Pressable
            style={styles.close}
            onPress={close}
            accessibilityRole="button"
            accessibilityLabel="Close and keep browsing"
          >
            <Ionicons name="close" size={26} color={colors.text} />
          </Pressable>
        ) : null}
        <ScrollView
          style={styles.fill}
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.hero}>
            <Logo variant="wordmark" height={LOGO_HEIGHT} />
          </View>
          <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">
            {title}
          </Text>
          {subtitle ? <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{subtitle}</Text> : null}
          {children ? <View style={styles.fields}>{children}</View> : null}
          {/* Scrolls while typing, so large text on a small screen still leaves room for the fields. */}
          {keyboardOpen ? accountLink : null}
        </ScrollView>

        <View style={styles.footer}>
          {error ? <ErrorBox message={error} /> : null}
          <PrimaryButton label={buttonLabel} onPress={onSubmit} loading={loading} disabled={disabled} />
          {secondary ? (
            <SecondaryButton label={secondary.label} onPress={secondary.onPress} disabled={loading || disabled} />
          ) : null}
          {keyboardOpen ? null : accountLink}
        </View>
      </SafeAreaView>
    </KeyboardView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  close: { alignSelf: 'flex-end', width: 48, height: 48, marginRight: 8, alignItems: 'center', justifyContent: 'center' },
  scroll: { paddingHorizontal: 20, paddingBottom: 16 },
  hero: { alignItems: 'center', paddingTop: 40, paddingBottom: 32 },
  title: { fontSize: 26, fontWeight: '700' },
  subtitle: { fontSize: 15, lineHeight: 21, marginTop: 8 },
  fields: { marginTop: 24, gap: 12 },
  footer: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 4, gap: 8 },
  link: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  linkText: { fontSize: 15, textAlign: 'center' },
  linkAction: { fontWeight: '600' },
  pressed: { opacity: 0.7 },
});
