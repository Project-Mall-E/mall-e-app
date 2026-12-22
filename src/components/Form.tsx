// The text field, main button and error box of the app's forms.
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, type TextInputProps } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text, TextInput } from './AppText';
import { useTheme } from '../context/ThemeContext';

export const CONTROL_HEIGHT = 52;

type TextFieldProps = Omit<TextInputProps, 'style' | 'placeholderTextColor'> & {
  /** Hides the text and adds a button that shows it. */
  password?: boolean;
};

export function TextField({ password, onFocus, onBlur, ...props }: TextFieldProps) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const [shown, setShown] = useState(false);

  return (
    <View
      style={[
        styles.field,
        { backgroundColor: colors.inputBg, borderColor: focused ? colors.primary : colors.border },
      ]}
    >
      <TextInput
        {...props}
        style={[styles.input, { color: colors.inputText }]}
        placeholderTextColor={colors.textTertiary}
        secureTextEntry={!!password && !shown}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
      />
      {password ? (
        <Pressable
          style={({ pressed }) => [styles.toggle, pressed && styles.pressed]}
          onPress={() => setShown((v) => !v)}
          accessibilityRole="button"
          accessibilityLabel={shown ? 'Hide password' : 'Show password'}
        >
          <Ionicons name={shown ? 'eye-off-outline' : 'eye-outline'} size={22} color={colors.textSecondary} />
        </Pressable>
      ) : null}
    </View>
  );
}

type PrimaryButtonProps = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** Shows a spinner in place of the label and blocks presses. */
  loading?: boolean;
  loadingLabel?: string;
};

export function PrimaryButton({ label, onPress, disabled, loading, loadingLabel }: PrimaryButtonProps) {
  const { colors } = useTheme();
  const off = disabled || loading;
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: colors.primary },
        off && styles.buttonOff,
        pressed && styles.pressed,
      ]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!off }}
    >
      {loading ? (
        <ActivityIndicator color={colors.primaryText} accessibilityLabel={loadingLabel} />
      ) : (
        <Text style={[styles.buttonText, { color: colors.primaryText }]}>{label}</Text>
      )}
    </Pressable>
  );
}

/** An error message, with an optional button to try again. */
export function ErrorBox({
  message,
  onRetry,
  retryDisabled,
}: {
  message: string;
  onRetry?: () => void;
  retryDisabled?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.errorBox, { backgroundColor: colors.errorBg }]} accessibilityRole="alert">
      <Ionicons name="alert-circle" size={20} color={colors.error} />
      <Text style={[styles.errorText, { color: colors.error }]}>{message}</Text>
      {onRetry ? (
        <Pressable onPress={onRetry} disabled={retryDisabled} hitSlop={12} accessibilityRole="button" accessibilityLabel="Retry">
          <Text style={[styles.retry, { color: colors.error }]}>Retry</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    minHeight: CONTROL_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderRadius: CONTROL_HEIGHT / 2,
    borderCurve: 'continuous',
  },
  input: { flex: 1, minHeight: CONTROL_HEIGHT - 3, paddingHorizontal: 18, paddingVertical: 8, fontSize: 16 },
  toggle: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  button: {
    minHeight: CONTROL_HEIGHT,
    paddingHorizontal: 18,
    borderRadius: CONTROL_HEIGHT / 2,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonOff: { opacity: 0.4 },
  buttonText: { fontSize: 17, fontWeight: '600' },
  pressed: { opacity: 0.7 },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderCurve: 'continuous',
  },
  errorText: { flex: 1, fontSize: 14, lineHeight: 20 },
  retry: { fontSize: 15, fontWeight: '700' },
});
