import React, { useMemo } from 'react';
import Toast, { BaseToast, type BaseToastProps, type ToastConfig } from 'react-native-toast-message';
import { useTheme } from '../context/ThemeContext';
import { fontStyle } from '../theme/typography';
import { DIALOG_RADIUS } from './Dialog';

export function ThemedToast() {
  const { colors } = useTheme();

  const toastConfig = useMemo<ToastConfig>(() => {
    const toast = (border: string) =>
      function renderToast({ text1, text2, onPress, text1Style, text2Style }: BaseToastProps) {
        return (
          <BaseToast
            text1={text1}
            text2={text2}
            onPress={onPress}
            style={{
              backgroundColor: colors.surfaceRaised,
              borderColor: border,
              borderLeftColor: border,
              borderWidth: 1,
              borderLeftWidth: 1,
              borderRadius: DIALOG_RADIUS,
              height: undefined,
              minHeight: 60,
              paddingVertical: 8,
            }}
            contentContainerStyle={{ paddingHorizontal: 20 }}
            text1Style={[{ fontSize: 15, color: colors.text }, text1Style, fontStyle('600')]}
            text2Style={[{ fontSize: 13, color: colors.textSecondary }, text2Style, fontStyle('500')]}
            text1NumberOfLines={3}
            text2NumberOfLines={6}
          />
        );
      };
    return { error: toast(colors.error), success: toast(colors.border) };
  }, [colors]);

  return <Toast config={toastConfig} />;
}
