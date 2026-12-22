// Holds the loading screen until the typeface is ready, so text never changes font on screen.
import React, { type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useFonts } from 'expo-font';
import { useTheme } from '../context/ThemeContext';
import { FONT_ASSETS, setFontsReady } from '../theme/typography';
import LogoLoader from './LogoLoader';

export function FontGate({ children }: { children: ReactNode }) {
  const [loaded, error] = useFonts(FONT_ASSETS);
  const { colors } = useTheme();

  if (!loaded && !error) {
    return (
      <View style={[styles.loading, { backgroundColor: colors.background }]}>
        <LogoLoader />
      </View>
    );
  }

  // On a load error the app starts with the system font.
  setFontsReady(loaded);
  return <>{children}</>;
}

const styles = StyleSheet.create({
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center' },
});
