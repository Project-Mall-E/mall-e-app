// src/context/ThemeContext.tsx
import React, { createContext, useContext, useState, useEffect, useCallback, useRef, ReactNode } from 'react';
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
  background:     '#FAF8FF',
  surface:        '#F3EFFB',
  surfaceRaised:  '#FFFFFF',
  border:         '#E2DAF3',
  text:           '#1A1429',
  textSecondary:  '#4A4360',
  textTertiary:   '#6B6580',
  tabBar:         '#F3EFFB',
  tabBarBorder:   '#E2DAF3',
  tabActive:      '#6D28D9',
  tabInactive:    '#756F8A',
  inputBg:        '#F3EFFB',
  inputText:      '#1A1429',
  error:          '#C62828',
  errorBg:        '#FFEBEE',
  headerBg:       '#FAF8FF',
  headerText:     '#1A1429',
  accentMuted:    '#EDE7FB',
  inverseText:    '#FFFFFF',
  primary:        '#6D28D9',
  primaryText:    '#FFFFFF',
  gradientStart:  '#7C3AED',
  gradientEnd:    '#5B21B6',
  tagBg:          '#EDE7FB',
};

export const darkColors: typeof lightColors = {
  background:     '#0F0B1A',
  surface:        '#181226',
  surfaceRaised:  '#221A35',
  border:         '#3A2F55',
  text:           '#F5F2FF',
  textSecondary:  '#C4BCD9',
  textTertiary:   '#A39BBA',
  tabBar:         '#181226',
  tabBarBorder:   '#3A2F55',
  tabActive:      '#A78BFA',
  tabInactive:    '#9A92B3',
  inputBg:        '#221A35',
  inputText:      '#F5F2FF',
  error:          '#FF6B61',
  errorBg:        '#3A1A24',
  headerBg:       '#181226',
  headerText:     '#F5F2FF',
  accentMuted:    '#2A1F4D',
  inverseText:    '#FFFFFF',
  primary:        '#A78BFA',
  primaryText:    '#1A0B3B',
  gradientStart:  '#A78BFA',
  gradientEnd:    '#9A78F2',
  tagBg:          '#2A1F4D',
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

  return (
    <ThemeContext.Provider value={{ dark, colors, themePreference, setThemePreference }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}
