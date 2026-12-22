// src/components/ProfileStoresSection.tsx
import React, { useState } from "react";
import { View, StyleSheet, Pressable, ScrollView } from "react-native";
import { Text } from "./AppText";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import EmptyState from "./EmptyState";
import { useUser } from "../context/UserContext";
import { useTheme } from "../context/ThemeContext";
import { RootStackParamList } from "../types";
import { formatStoreName } from '../utils/storeName';

/** Lists the stores the user follows, with a button to unfollow each one. */
export default function ProfileStoresSection() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { subscribedStores, toggleStoreSubscription } = useUser();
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
      <Pressable
        style={s.browseRow}
        onPress={() => navigation.navigate("Stores")}
        accessibilityRole="button"
        accessibilityLabel="Browse all stores"
      >
        <Ionicons name="storefront-outline" size={20} color={colors.text} />
        <Text style={s.browseText}>Browse all stores</Text>
        <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
      </Pressable>
      {shown.map((store) => {
        const following = subscribedStores.includes(store);
        return (
          <View key={store} style={s.row}>
            <View style={s.avatar}>
              <Text style={s.avatarText}>{formatStoreName(store).charAt(0)}</Text>
            </View>
            <Text style={s.name} numberOfLines={1}>
              {formatStoreName(store)}
            </Text>
            <Pressable
              style={[s.followingButton, !following && s.followButton]}
              onPress={() => handlePress(store, following)}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel={
                following
                  ? `Following ${formatStoreName(store)}. Tap to unfollow.`
                  : `Follow ${formatStoreName(store)}`
              }
            >
              <Text style={[s.followingText, !following && s.followText]}>
                {following ? "Following" : "Follow"}
              </Text>
            </Pressable>
          </View>
        );
      })}
    </ScrollView>
  );
}

function makeStyles(colors: ReturnType<typeof useTheme>["colors"]) {
  return StyleSheet.create({
    list: { padding: 16, gap: 12 },
    browseRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      minHeight: 48,
      paddingHorizontal: 12,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border,
    },
    browseText: { flex: 1, color: colors.text, fontSize: 16, fontWeight: "600" },
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      padding: 12,
      borderRadius: 12,
      backgroundColor: colors.surface,
    },
    avatar: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.tabActive,
    },
    avatarText: { color: colors.primaryText, fontSize: 18, fontWeight: "700" },
    name: { flex: 1, color: colors.text, fontSize: 16, fontWeight: "600" },
    followingButton: {
      paddingVertical: 8,
      paddingHorizontal: 14,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border,
    },
    followingText: { color: colors.text, fontSize: 14, fontWeight: "600" },
    followButton: {
      backgroundColor: colors.tabActive,
      borderColor: colors.tabActive,
    },
    followText: { color: colors.primaryText },
  });
}
