// src/context/ThemeContext.tsx
import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef, ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import {
  ThemePreference,
  loadThemePreference,
  saveThemePreference,
  resolveDark,
} from '../lib/themePreference';

interface ThemeContextType {
  dark: boolean;
  colors: typeof lightColors;
  themePreference: ThemePreference;
  setThemePreference: (preference: ThemePreference) => void;
}

export const lightColors = {
  background:     '#FFFFFF',
  surface:        '#F6F6F7',
  surfaceRaised:  '#FFFFFF',
  border:         '#E4E5E8',
  text:           '#111113',
  textSecondary:  '#55585F',
  textTertiary:   '#63666D',
  tabBar:         '#FFFFFF',
  tabBarBorder:   '#E4E5E8',
  tabActive:      '#5B16EB',
  tabInactive:    '#63666D',
  inputBg:        '#F6F6F7',
  inputText:      '#111113',
  error:          '#C62828',
  errorBg:        '#FFEBEE',
  headerBg:       '#FFFFFF',
  headerText:     '#111113',
  accentMuted:    '#F1ECFE',
  inverseText:    '#FFFFFF',
  primary:        '#5B16EB',
  primaryText:    '#FFFFFF',
  gradientStart:  '#5B16EB',
  gradientEnd:    '#5B16EB',
  tagBg:          '#F1ECFE',
};

export const darkColors: typeof lightColors = {
  background:     '#0E0E10',
  surface:        '#17171A',
  surfaceRaised:  '#1F1F23',
  border:         '#2A2B30',
  text:           '#F4F4F6',
  textSecondary:  '#B4B6BE',
  textTertiary:   '#A3A5AD',
  tabBar:         '#0E0E10',
  tabBarBorder:   '#2A2B30',
  tabActive:      '#B9A2FF',
  tabInactive:    '#A3A5AD',
  inputBg:        '#17171A',
  inputText:      '#F4F4F6',
  error:          '#FF6B61',
  errorBg:        '#3A1A24',
  headerBg:       '#0E0E10',
  headerText:     '#F4F4F6',
  accentMuted:    '#2A2142',
  inverseText:    '#FFFFFF',
  primary:        '#B9A2FF',
  primaryText:    '#17092F',
  gradientStart:  '#B9A2FF',
  gradientEnd:    '#B9A2FF',
  tagBg:          '#2A2142',
};

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const scheme = useColorScheme();
  const [themePreference, setPreferenceState] = useState<ThemePreference>('system');

  const userChose = useRef(false);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    let active = true;
    loadThemePreference().then(saved => {
      if (active && !userChose.current) setPreferenceState(saved);
    });
    return () => {
      active = false;
    };
  }, []);

  const setThemePreference = useCallback((preference: ThemePreference) => {
    userChose.current = true;
    setPreferenceState(preference);
    // Chain the writes so the last selection is the one that is stored.
    saveQueue.current = saveQueue.current
      .then(() => saveThemePreference(preference))
      .catch(() => {});
  }, []);

  const dark = resolveDark(themePreference, scheme);
  const colors = dark ? darkColors : lightColors;

  const value = useMemo(
    () => ({ dark, colors, themePreference, setThemePreference }),
    [dark, colors, themePreference, setThemePreference]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}
