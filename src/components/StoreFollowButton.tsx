// Store name that follows or unfollows the store when tapped.
import React from 'react';
import { Pressable, StyleSheet, TextStyle } from 'react-native';
import { Text } from './AppText';
import { Ionicons } from '@expo/vector-icons';
import { useUser } from '../context/UserContext';
import { formatStoreName } from '../utils/storeName';

type Props = {
  store: string;
  /** Color of the store name and the icon. */
  color: string;
  nameStyle?: TextStyle;
};

const StoreFollowButton = ({ store, color, nameStyle }: Props) => {
  const { subscribedStores, toggleStoreSubscription } = useUser();
  const following = subscribedStores.includes(store);

  return (
    <Pressable
      style={styles.button}
      onPress={() => toggleStoreSubscription(store)}
      accessibilityRole="button"
      accessibilityLabel={following ? `Unfollow ${formatStoreName(store)}` : `Follow ${formatStoreName(store)}`}
      accessibilityState={{ selected: following }}
    >
      <Text style={[styles.name, { color }, nameStyle]}>{formatStoreName(store)}</Text>
      <Ionicons
        name={following ? 'checkmark-circle' : 'add-circle-outline'}
        size={20}
        color={color}
      />
      {following ? <Text style={[styles.status, { color }]}>Following</Text> : null}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  button: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 8,
  },
  status: {
    fontSize: 12,
    fontWeight: '600',
  },
  name: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
});

export default StoreFollowButton;
