// Store name with a Follow button; a tap on either follows or unfollows the store.
import React from 'react';
import { Pressable, StyleSheet, TextStyle } from 'react-native';
import { Text } from './AppText';
import FollowPill from './FollowPill';
import { useUserActions, useUserSelector } from '../context/UserContext';
import { formatStoreName } from '../utils/storeName';

type Props = {
  store: string;
  /** Color of the store name and the button. */
  color: string;
  nameStyle?: TextStyle;
};

const StoreFollowButton = ({ store, color, nameStyle }: Props) => {
  const { toggleStoreSubscription } = useUserActions();
  const following = useUserSelector((values) => values.subscribedStores.includes(store));

  return (
    <Pressable
      style={styles.button}
      onPress={() => toggleStoreSubscription(store)}
      accessibilityRole="button"
      accessibilityLabel={following ? `Unfollow ${formatStoreName(store)}` : `Follow ${formatStoreName(store)}`}
      accessibilityState={{ selected: following }}
    >
      <Text style={[styles.name, { color }, nameStyle]}>{formatStoreName(store)}</Text>
      <FollowPill following={following} color={color} />
    </Pressable>
  );
};

const styles = StyleSheet.create({
  button: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 12,
  },
  name: {
    flexShrink: 1,
    fontSize: 13,
    fontWeight: '600',
  },
});

export default StoreFollowButton;
