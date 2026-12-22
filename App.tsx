// App.tsx
import { useEffect, useMemo, type ReactNode } from 'react';
import { Linking } from 'react-native';
import {
  NavigationContainer,
  DefaultTheme,
  DarkTheme,
  type Theme as NavigationTheme,
} from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import { UserProvider } from './src/context/UserContext';
import RootNavigator from './src/navigation/RootNavigator';
import { isAuthDeepLink, setSessionFromUrl } from './src/lib/authRedirect';
import { ThemeProvider, useTheme } from './src/context/ThemeContext';
import { ThemedToast } from './src/components/ThemedToast';
import { FontGate } from './src/components/FontGate';
import { navigationFonts } from './src/theme/typography';

function useAuthDeepLink() {
  useEffect(() => {
    const handleUrl = (event: { url: string }) => {
      if (isAuthDeepLink(event.url)) {
        setSessionFromUrl(event.url);
      }
    };

    const subscription = Linking.addEventListener('url', handleUrl);
    Linking.getInitialURL().then(url => {
      if (isAuthDeepLink(url)) {
        setSessionFromUrl(url);
      }
    });
    return () => subscription.remove();
  }, []);
}

function ThemedNavigation() {
  const { dark, colors } = useTheme();
  const navigationTheme = useMemo((): NavigationTheme => {
    const base = dark ? DarkTheme : DefaultTheme;
    return {
      ...base,
      fonts: navigationFonts(base.fonts),
      colors: {
        ...base.colors,
        primary: colors.tabActive,
        background: colors.background,
        card: colors.surfaceRaised,
        text: colors.text,
        border: colors.border,
        notification: colors.tabActive,
      },
    };
  }, [dark, colors]);

  return (
    <NavigationContainer theme={navigationTheme}>
      <RootNavigator />
      <StatusBar style="auto" />
      <ThemedToast />
    </NavigationContainer>
  );
}

/** Saved items belong to the signed-in account. */
function AccountUserProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  return <UserProvider userId={user?.id ?? null}>{children}</UserProvider>;
}

export default function App() {
  useAuthDeepLink();

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <AccountUserProvider>
            <FontGate>
              <ThemedNavigation />
            </FontGate>
          </AccountUserProvider>
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
