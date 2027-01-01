// From the signed-out app to a signed-in one, with the real navigators and saved items.
import React, { useSyncExternalStore } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import RootNavigator from './RootNavigator';
import { ThemeProvider } from '../context/ThemeContext';
import { AccountRequestProvider, useAccountRequest } from '../context/AccountRequestContext';
import { UserProvider } from '../context/UserContext';

type Auth = { userId: string | null; onboarded: boolean; linkError?: 'expired' | null };

let mockState: Auth = { userId: null, onboarded: true };
const mockListeners = new Set<() => void>();
function mockSetAuth(next: Auth) {
  mockState = next;
  mockListeners.forEach((listener) => listener());
}
const mockSubscribe = (listener: () => void) => {
  mockListeners.add(listener);
  return () => void mockListeners.delete(listener);
};

jest.mock('../context/AuthContext', () => ({
  useAuth: () => {
    const { useSyncExternalStore: useStore } = jest.requireActual('react');
    const { userId, onboarded, linkError = null } = useStore(mockSubscribe, () => mockState);
    return {
      session: userId ? {} : null,
      user: userId ? { id: userId } : null,
      profile: userId ? { onboarded_at: onboarded ? '2026-12-01' : null } : null,
      profileStatus: 'ready',
      loading: false,
      linkError,
      clearLinkError: () => mockSetAuth({ ...mockState, linkError: null }),
    };
  },
}));

const mockProduct = {
  store: 'Gap',
  item_name: 'Linen shirt',
  item_image_link: 'https://example.test/shirt.png',
  item_link: 'https://example.test/item/shirt',
  price: '$40',
  tags: [],
};

jest.mock('../screens/HomeScreen', () => {
  const { Pressable, Text } = jest.requireActual('react-native');
  const { useNavigation: useNav } = jest.requireActual('@react-navigation/native');
  const Home = () => {
    const navigation = useNav();
    return (
      <Pressable onPress={() => navigation.navigate('ProductDetail', { product: mockProduct })}>
        <Text>OPEN PRODUCT</Text>
      </Pressable>
    );
  };
  return { __esModule: true, default: Home };
});
jest.mock('../screens/ProductDetailScreen', () => {
  const { Pressable, Text, View } = jest.requireActual('react-native');
  const { useUserActions, useIsFavorite, useUserSelector } = jest.requireActual('../context/UserContext');
  const { useAccountRequest } = jest.requireActual('../context/AccountRequestContext');
  const Detail = () => {
    const { toggleFavorite, toggleStoreSubscription, requireAccount } = useUserActions();
    const { listSheetFor } = useAccountRequest();
    const saved = useIsFavorite(mockProduct.item_link);
    const follows = useUserSelector((v: { subscribedStores: string[] }) => v.subscribedStores.includes('Gap'));
    return (
      <View>
        <Text>{saved ? 'SAVED' : 'NOT SAVED'}</Text>
        <Text>{follows ? 'FOLLOWING' : 'NOT FOLLOWING'}</Text>
        <Pressable onPress={() => toggleFavorite(mockProduct)}>
          <Text>HEART</Text>
        </Pressable>
        <Pressable onPress={() => toggleStoreSubscription('Gap')}>
          <Text>FOLLOW</Text>
        </Pressable>
        <Pressable onPress={() => requireAccount({ kind: 'lists', product: mockProduct })}>
          <Text>ADD TO LIST</Text>
        </Pressable>
        <Pressable onPress={() => requireAccount({ kind: 'shoppingProfile' })}>
          <Text>SIZES</Text>
        </Pressable>
        {listSheetFor === mockProduct.item_link ? <Text>LIST SHEET</Text> : null}
      </View>
    );
  };
  return { __esModule: true, default: Detail };
});
jest.mock('../screens/ExploreScreen', () => () => null);
jest.mock('../screens/SearchScreen', () => () => null);
jest.mock('../screens/ProfileScreen', () => () => null);
jest.mock('../screens/SettingsScreen', () => {
  const { Text } = jest.requireActual('react-native');
  return { __esModule: true, default: () => <Text>SETTINGS</Text> };
});
jest.mock('../screens/StoresScreen', () => () => null);
jest.mock('../hooks/useNewStores', () => ({ useNewStores: () => ({ hasNewStores: false }) }));
jest.mock('./AuthNavigator', () => {
  const { Text } = jest.requireActual('react-native');
  const Auth = ({ initialScreen }: { initialScreen?: string }) => <Text>AUTH {initialScreen}</Text>;
  return { __esModule: true, default: Auth };
});
jest.mock('./OnboardingNavigator', () => {
  const { Text } = jest.requireActual('react-native');
  return { __esModule: true, default: () => <Text>ONBOARDING</Text> };
});

// Goes back the way the close button and Android Back do.
const navigationRef = createNavigationContainerRef();
const goBack = () => navigationRef.goBack();

function App() {
  const { userId } = useSyncExternalStore(mockSubscribe, () => mockState);
  const { ask } = useAccountRequest();
  return (
    <UserProvider userId={userId} onNeedsAccount={ask}>
      <NavigationContainer ref={navigationRef}>
        <RootNavigator />
      </NavigationContainer>
    </UserProvider>
  );
}

const settle = () => act(async () => {});
const press = async (label: string) => {
  await fireEvent.press(screen.getByText(label));
  await settle();
};
const signIn = async (onboarded = true) => {
  await act(async () => mockSetAuth({ userId: 'u1', onboarded }));
  await settle();
};

async function openProduct() {
  await render(
    <ThemeProvider>
      <AccountRequestProvider>
        <App />
      </AccountRequestProvider>
    </ThemeProvider>
  );
  await settle();
  await press('OPEN PRODUCT');
}

beforeEach(async () => {
  mockState = { userId: null, onboarded: true };
  await AsyncStorage.clear();
});

describe('browsing signed out', () => {
  it('saves the product after sign-in, and comes back to it', async () => {
    await openProduct();
    await press('HEART');
    expect(screen.getByText('Create a free account to save this and see it on any phone.')).toBeTruthy();
    expect(screen.getByText('NOT SAVED')).toBeTruthy();
    await press('Sign in');
    expect(screen.getByText('AUTH SignIn')).toBeTruthy();
    await signIn();
    expect(screen.queryByText(/AUTH/)).toBeNull();
    expect(screen.getByText('SAVED')).toBeTruthy();
  });

  it('follows the store after a new account has done its setup', async () => {
    await openProduct();
    await press('FOLLOW');
    await press('Create account');
    expect(screen.getByText('AUTH SignUp')).toBeTruthy();
    await signIn(false);
    expect(screen.getByText('ONBOARDING')).toBeTruthy();
    // The setup cannot be backed out of.
    await act(async () => goBack());
    expect(screen.getByText('ONBOARDING')).toBeTruthy();
    // The product page stays behind the setup, and nothing is followed yet.
    expect(screen.getByText('NOT FOLLOWING', { includeHiddenElements: true })).toBeTruthy();
    await signIn(true);
    expect(screen.queryByText('ONBOARDING')).toBeNull();
    expect(screen.getByText('FOLLOWING')).toBeTruthy();
  });

  it.each([
    ['ADD TO LIST', 'LIST SHEET'],
    ['SIZES', 'SETTINGS'],
  ])('goes on with %s after sign-in', async (tapped, shown) => {
    await openProduct();
    await press(tapped);
    await press('Sign in');
    await signIn();
    expect(screen.queryByText(/AUTH/)).toBeNull();
    expect(screen.getByText(shown)).toBeTruthy();
  });

  it('drops the action when the request is closed', async () => {
    await openProduct();
    await press('HEART');
    await press('Not now');
    expect(screen.queryByText('Sign in to continue')).toBeNull();
    await signIn();
    expect(screen.getByText('NOT SAVED')).toBeTruthy();
  });

  it('opens the sign-in screens for each email link that fails', async () => {
    await openProduct();
    for (let link = 0; link < 2; link++) {
      await act(async () => mockSetAuth({ ...mockState, linkError: 'expired' }));
      await settle();
      expect(screen.getByText('AUTH SignIn')).toBeTruthy();
      await act(async () => goBack());
      await settle();
      expect(screen.queryByText(/AUTH/)).toBeNull();
    }
  });

  it('drops the action when the sign-in screens are closed', async () => {
    await openProduct();
    await press('HEART');
    await press('Sign in');
    await act(async () => goBack());
    await settle();
    expect(screen.queryByText(/AUTH/)).toBeNull();
    await signIn();
    expect(screen.getByText('NOT SAVED')).toBeTruthy();
  });
});
