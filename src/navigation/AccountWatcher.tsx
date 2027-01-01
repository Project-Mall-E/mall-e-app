// Opens the account screen when a sign-in needs it, and finishes what the user started before.
import React, { useEffect } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth } from '../context/AuthContext';
import { useAccountRequest } from '../context/AccountRequestContext';
import { useUserActions, useUserSelector } from '../context/UserContext';
import { useAccountGate } from '../hooks/useAccountGate';
import SignInRequest from '../components/SignInRequest';
import type { RootStackParamList } from '../types';

export default function AccountWatcher() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { linkError } = useAuth();
  const gate = useAccountGate();
  const { pending, setPending, setListSheetFor, dismiss } = useAccountRequest();
  const { toggleFavorite, toggleStoreSubscription } = useUserActions();
  const favoriteLinks = useUserSelector((values) => values.favoriteLinks);
  const followed = useUserSelector((values) => values.subscribedStores);

  // An email link can sign the user in, or fail, while the account screen is closed.
  useEffect(() => {
    if (gate === 'signedOut') {
      if (linkError) navigation.navigate('Account', { start: 'SignIn' });
    } else if (gate !== 'ready') {
      navigation.navigate('Account');
    }
  }, [gate, linkError, navigation]);

  useEffect(() => {
    if (gate === 'signedOut') return;
    dismiss();
    if (gate !== 'ready' || !pending) return;
    setPending(null);
    // A save or a follow is only added: the account may have it already.
    if (pending.kind === 'favorite') {
      if (!favoriteLinks.has(pending.product.item_link)) toggleFavorite(pending.product);
    } else if (pending.kind === 'follow') {
      if (!followed.includes(pending.store)) toggleStoreSubscription(pending.store);
    } else if (pending.kind === 'lists') {
      if (pending.product) setListSheetFor(pending.product.item_link);
    } else if (pending.kind === 'shoppingProfile') {
      navigation.navigate('Settings');
    }
  }, [gate, pending, setPending, dismiss, favoriteLinks, followed, toggleFavorite, toggleStoreSubscription, setListSheetFor, navigation]);

  return gate === 'signedOut' ? <SignInRequest /> : null;
}
