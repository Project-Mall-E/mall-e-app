import React, { useState, useRef } from "react";
import { ScrollView, Linking, View, StyleSheet } from "react-native";
import { Text } from "../components/AppText";
import Constants from "expo-constants";
import Toast from "react-native-toast-message";
import { useAuth } from "../context/AuthContext";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../types";
import { useTheme } from "../context/ThemeContext";
import { useSubscribedStores, useUserActions } from "../context/UserContext";
import { useConfirm } from "../components/ConfirmDialog";
import SettingsSection from "../components/SettingsSection";
import SettingsRow from "../components/SettingsRow";
import EditProfileFieldModal, {
  type ProfileField,
} from "../components/EditProfileFieldModal";
import ShoppingProfileModal, {
  type ShoppingProfileField,
} from "../components/ShoppingProfileModal";
import { useShoppingProfile } from "../hooks/useShoppingProfile";
import { profileRowValues } from "../utils/profileOptions";
import ChangePasswordModal from "../components/ChangePasswordModal";
import DeleteAccountModal from "../components/DeleteAccountModal";
import ThemePickerModal, { THEME_LABELS } from "../components/ThemePickerModal";
import { SUPPORT_EMAIL, TERMS_URL, PRIVACY_URL } from "../config/appLinks";
import {
  requestAccountDeletion,
  type PasswordProof,
} from "../lib/accountDeletion";

function showError(title: string, message: string) {
  Toast.show({
    type: "error",
    text1: title,
    text2: message,
    position: "bottom",
    visibilityTime: 5500,
  });
}

async function openUrl(url: string, failTitle: string) {
  try {
    await Linking.openURL(url);
  } catch {
    showError(failTitle, "No app on this device can open that link.");
  }
}

/** True when the signed-in user has a password (not only Apple or Google sign-in). */
function hasPassword(identities: { provider: string }[] | undefined): boolean {
  if (!identities || identities.length === 0) return true;
  return identities.some((i) => i.provider === "email");
}

export default function SettingsScreen() {
  const { user, profile, signOut } = useAuth();
  const { colors, themePreference } = useTheme();
  const { resetUserData } = useUserActions();
  const subscribedStores = useSubscribedStores();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const shopping = useShoppingProfile();
  const rows = profileRowValues(shopping, shopping.isOnboarded);
  const [profileField, setProfileField] = useState<ShoppingProfileField | null>(null);
  const lastProfileField = useRef<ShoppingProfileField>("shoppingFor");
  if (profileField) lastProfileField.current = profileField;
  const [editField, setEditField] = useState<ProfileField | null>(null);
  // Keeps the field while the dialog fades out.
  const lastField = useRef<ProfileField>("name");
  if (editField) lastField.current = editField;
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const { confirm, dialog } = useConfirm();

  const logOut = async () => {
    setBusy(true);
    try {
      await signOut();
    } catch (e) {
      showError(
        "Could not log out",
        e instanceof Error && e.message ? e.message : "Try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const confirmLogOut = () =>
    confirm({
      title: "Log out",
      message: "Are you sure you want to log out?",
      confirmText: "Log out",
      onConfirm: logOut,
    });

  /** Returns the reason when nothing was deleted, else signs out and returns null. */
  const deleteAccount = async (proof?: PasswordProof): Promise<string | null> => {
    setBusy(true);
    const { error } = await requestAccountDeletion(proof);
    if (error) {
      setBusy(false);
      return error;
    }
    resetUserData();
    try {
      await signOut();
    } catch (e) {
      showError(
        "Account deleted",
        e instanceof Error && e.message
          ? `Could not sign out: ${e.message}`
          : "Could not sign out. Close the app and open it again.",
      );
    } finally {
      setBusy(false);
    }
    return null;
  };

  const deleteWithoutPassword = async () => {
    const error = await deleteAccount();
    if (error) showError("Could not delete account", error);
  };

  const confirmDelete = () =>
    confirm({
      title: "Delete account",
      message: "This permanently deletes your account and all of your data.",
      confirmText: "Continue",
      onConfirm: () => {
        if (hasPassword(user?.identities)) {
          setDeleteOpen(true);
          return;
        }
        confirm({
          title: "Are you absolutely sure?",
          message: "This cannot be undone.",
          confirmText: "Delete my account",
          onConfirm: deleteWithoutPassword,
        });
      },
    });

  const fullName = [profile?.first_name, profile?.last_name]
    .map((n) => n?.trim())
    .filter(Boolean)
    .join(" ");
  const version = Constants.expoConfig?.version ?? "—";

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
    >
      <SettingsSection title="Account">
        <SettingsRow
          icon="person-outline"
          label="Name"
          value={fullName || "Add your name"}
          chevron
          onPress={() => setEditField("name")}
        />
        <SettingsRow
          icon="at-outline"
          label="Username"
          value={profile?.username?.trim() || "Add a username"}
          chevron
          onPress={() => setEditField("username")}
        />
        <SettingsRow
          icon="mail-outline"
          label="Email"
          value={user?.email ?? "—"}
        />
        {hasPassword(user?.identities) ? (
          <SettingsRow
            icon="key-outline"
            label="Change password"
            chevron
            onPress={() => setPasswordOpen(true)}
          />
        ) : null}
      </SettingsSection>

      <SettingsSection title="Shopping profile">
        <SettingsRow
          icon="people-outline"
          label="Shopping for"
          value={rows.shoppingFor}
          chevron
          onPress={() => setProfileField("shoppingFor")}
        />
        <SettingsRow
          icon="resize-outline"
          label="Sizes"
          value={rows.sizes}
          chevron
          onPress={() => setProfileField("sizes")}
        />
        <SettingsRow
          icon="shirt-outline"
          label="Categories"
          value={rows.categories}
          chevron
          onPress={() => setProfileField("categories")}
        />
        <SettingsRow
          icon="cash-outline"
          label="Price range"
          value={rows.price}
          chevron
          onPress={() => setProfileField("price")}
        />
        <SettingsRow
          icon="storefront-outline"
          label="Followed shops"
          value={`${subscribedStores.length} ${subscribedStores.length === 1 ? "shop" : "shops"}`}
          chevron
          onPress={() => navigation.navigate("Stores")}
        />
      </SettingsSection>

      <SettingsSection title="Appearance">
        <SettingsRow
          icon="contrast-outline"
          label="Theme"
          value={THEME_LABELS[themePreference]}
          chevron
          onPress={() => setThemeOpen(true)}
        />
      </SettingsSection>

      <SettingsSection title="Help and about">
        <SettingsRow
          icon="help-buoy-outline"
          label="Contact support"
          chevron
          onPress={() =>
            openUrl(`mailto:${SUPPORT_EMAIL}`, "Could not open email")
          }
        />
        <SettingsRow
          icon="document-text-outline"
          label="Terms of Service"
          chevron
          onPress={() => openUrl(TERMS_URL, "Could not open link")}
        />
        <SettingsRow
          icon="shield-checkmark-outline"
          label="Privacy Policy"
          chevron
          onPress={() => openUrl(PRIVACY_URL, "Could not open link")}
        />
        <SettingsRow
          icon="information-circle-outline"
          label="Version"
          value={version}
        />
      </SettingsSection>

      <SettingsSection>
        <SettingsRow
          icon="log-out-outline"
          label="Log out"
          destructive
          disabled={busy}
          onPress={confirmLogOut}
        />
        <SettingsRow
          icon="trash-outline"
          label="Delete account"
          destructive
          disabled={busy}
          onPress={confirmDelete}
        />
      </SettingsSection>

      <View style={styles.footer}>
        <Text style={{ color: colors.textTertiary, fontSize: 12 }}>Mall-E</Text>
      </View>

      <EditProfileFieldModal
        visible={editField !== null}
        field={lastField.current}
        onClose={() => setEditField(null)}
      />
      <ShoppingProfileModal
        visible={profileField !== null}
        field={lastProfileField.current}
        onClose={() => setProfileField(null)}
      />
      <ChangePasswordModal
        visible={passwordOpen}
        email={user?.email ?? ""}
        onClose={() => setPasswordOpen(false)}
      />
      <DeleteAccountModal
        visible={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onDelete={(password) =>
          deleteAccount({ email: user?.email ?? "", password })
        }
      />
      <ThemePickerModal
        visible={themeOpen}
        onClose={() => setThemeOpen(false)}
      />
      {dialog}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: 40 },
  footer: { alignItems: "center", marginTop: 24 },
});
