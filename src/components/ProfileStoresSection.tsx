// src/components/ProfileStoresSection.tsx
import React, { useState } from "react";
import { View, StyleSheet, Pressable, ScrollView } from "react-native";
import { Text } from "./AppText";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import EmptyState from "./EmptyState";
import StoreRow from "./StoreRow";
import { FEED } from "./feedLayout";
import { useSubscribedStores, useUserActions } from "../context/UserContext";
import { useTheme } from "../context/ThemeContext";
import { RootStackParamList } from "../types";
import { formatStoreName } from '../utils/storeName';

/** Lists the stores the user follows, with a button to unfollow each one. */
export default function ProfileStoresSection() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const subscribedStores = useSubscribedStores();
  const { toggleStoreSubscription } = useUserActions();
  const { colors } = useTheme();
  const s = makeStyles(colors);
  // Keep a store listed after an unfollow so one tap undoes it. Without this, removing the
  // last store leaves no way to follow again: Home only shows products from followed stores.
  // Only stores unfollowed during this session are remembered, so nothing is seeded before
  // the saved follow list has loaded.
  const [unfollowed, setUnfollowed] = useState<string[]>([]);
  const shown = [
    ...subscribedStores,
    ...unfollowed.filter((store) => !subscribedStores.includes(store)),
  ];

  const handlePress = (store: string, following: boolean) => {
    if (following) {
      setUnfollowed((prev) => (prev.includes(store) ? prev : [...prev, store]));
    }
    toggleStoreSubscription(store);
  };

  if (shown.length === 0) {
    return (
      <EmptyState
        icon="storefront-outline"
        title="No stores yet"
        hint="Stores you follow will show up here."
        actionLabel="Find stores"
        onAction={() => navigation.navigate("Stores")}
      />
    );
  }

  return (
    <ScrollView contentContainerStyle={s.list}>
      <View style={s.browseWrap}>
        <Pressable
          style={({ pressed }) => [s.browseRow, pressed && s.pressed]}
          onPress={() => navigation.navigate("Stores")}
          accessibilityRole="button"
          accessibilityLabel="Browse all stores"
        >
          <Ionicons name="storefront-outline" size={22} color={colors.text} />
          <Text style={s.browseText}>Browse all stores</Text>
          <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
        </Pressable>
      </View>
      {shown.map((store) => {
        const following = subscribedStores.includes(store);
        return (
          <StoreRow
            key={store}
            name={formatStoreName(store)}
            following={following}
            onToggle={() => handlePress(store, following)}
          />
        );
      })}
    </ScrollView>
  );
}

function makeStyles(colors: ReturnType<typeof useTheme>["colors"]) {
  return StyleSheet.create({
    list: { paddingBottom: 16 },
    browseWrap: { paddingHorizontal: FEED.sidePad },
    browseRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      minHeight: 56,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    browseText: { flex: 1, color: colors.text, fontSize: 16, fontWeight: "600" },
    pressed: { opacity: 0.7 },
  });
}
