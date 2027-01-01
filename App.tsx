// App.tsx
import './src/lib/startErrorReporting';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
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
import { AccountRequestProvider, useAccountRequest } from './src/context/AccountRequestContext';
import { useSignOutCount } from './src/hooks/useSignOutCount';
import { createAccountSavedItemsStore } from './src/lib/accountSavedItems';
import RootNavigator from './src/navigation/RootNavigator';
import { isAuthDeepLink } from './src/lib/authRedirect';
import { ThemeProvider, useTheme } from './src/context/ThemeContext';
import { ThemedToast } from './src/components/ThemedToast';
import { SavedItemsNotices } from './src/components/SavedItemsNotices';
import { FontGate } from './src/components/FontGate';
import { navigationFonts } from './src/theme/typography';

/** Hands links that open the app to the auth state. */
function AuthDeepLinks() {
  const { openAuthLink } = useAuth();

  useEffect(() => {
    const handleUrl = (event: { url: string }) => {
      if (isAuthDeepLink(event.url)) {
        openAuthLink(event.url);
      }
    };

    const subscription = Linking.addEventListener('url', handleUrl);
    Linking.getInitialURL().then(url => {
      if (isAuthDeepLink(url)) {
        openAuthLink(url);
      }
    });
    return () => subscription.remove();
  }, [openAuthLink]);

  return null;
}

function ThemedNavigation() {
  const { dark, colors } = useTheme();
  // A new container after each sign-out, so no screen keeps data of the old account.
  const signOuts = useSignOutCount();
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
    <NavigationContainer key={signOuts} theme={navigationTheme}>
      <RootNavigator />
      <StatusBar style="auto" />
      <ThemedToast />
      <SavedItemsNotices />
    </NavigationContainer>
  );
}

/** Saved items belong to the signed-in account. */
function AccountUserProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [savedItemsStore] = useState(() => createAccountSavedItemsStore());
  const { ask } = useAccountRequest();
  return (
    <UserProvider userId={user?.id ?? null} savedItemsStore={savedItemsStore} onNeedsAccount={ask}>
      {children}
    </UserProvider>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <AuthProvider>
          <AuthDeepLinks />
          <AccountRequestProvider>
            <AccountUserProvider>
              <FontGate>
                <ThemedNavigation />
              </FontGate>
            </AccountUserProvider>
          </AccountRequestProvider>
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
