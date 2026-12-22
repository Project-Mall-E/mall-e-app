import React, { useMemo } from 'react';
import Toast, { BaseToast, type ToastConfig } from 'react-native-toast-message';
import { useTheme } from '../context/ThemeContext';
import { fontStyle } from '../theme/typography';

export function ThemedToast() {
  const { colors } = useTheme();

  const toastConfig = useMemo<ToastConfig>(
    () => ({
      error: ({ text1, text2, onPress, text1Style, text2Style }) => (
        <BaseToast
          text1={text1}
          text2={text2}
          onPress={onPress}
          style={{
            borderLeftColor: colors.error,
            backgroundColor: colors.surfaceRaised,
            borderColor: colors.border,
            borderWidth: 1,
            borderLeftWidth: 5,
            height: undefined,
            minHeight: 60,
          }}
          contentContainerStyle={{ paddingHorizontal: 15 }}
          text1Style={[{ fontSize: 15, color: colors.text }, text1Style, fontStyle('600')]}
          text2Style={[{ fontSize: 13, color: colors.textSecondary }, text2Style, fontStyle('500')]}
          text2NumberOfLines={6}
        />
      ),
    }),
    [colors],
  );

  return <Toast config={toastConfig} />;
}
