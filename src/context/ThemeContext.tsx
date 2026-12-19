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
  background:     '#FFFFFF',
  surface:        '#F2F2F7',
  surfaceRaised:  '#FFFFFF',
  border:         '#E5E5EA',
  text:           '#000000',
  textSecondary:  '#666666',
  textTertiary:   '#999999',
  tabBar:         '#FFFFFF',
  tabBarBorder:   '#E5E5EA',
  tabActive:      '#007AFF',
  tabInactive:    '#8E8E93',
  inputBg:        '#F5F5F5',
  inputText:      '#000000',
  error:          '#C62828',
  errorBg:        '#FFEBEE',
  headerBg:       '#FFFFFF',
  headerText:     '#000000',
  accentMuted:    '#E3F2FD',
  inverseText:    '#FFFFFF',
};

export const darkColors: typeof lightColors = {
  background:     '#000000',
  surface:        '#1C1C1E',
  surfaceRaised:  '#2C2C2E',
  border:         '#3A3A3C',
  text:           '#FFFFFF',
  textSecondary:  '#EBEBF5CC',
  textTertiary:   '#636366',
  tabBar:         '#1C1C1E',
  tabBarBorder:   '#3A3A3C',
  tabActive:      '#0A84FF',
  tabInactive:    '#636366',
  inputBg:        '#2C2C2E',
  inputText:      '#FFFFFF',
  error:          '#FF453A',
  errorBg:        '#3A1A1A',
  headerBg:       '#1C1C1E',
  headerText:     '#FFFFFF',
  accentMuted:    '#1A2744',
  inverseText:    '#FFFFFF',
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
