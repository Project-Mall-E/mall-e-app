// src/screens/ProfileScreen.tsx
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  TextInput,
  ActivityIndicator,
  Modal,
  ScrollView,
  Alert,
  Platform,
  useWindowDimensions,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import Toast from 'react-native-toast-message';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { supabase } from '../lib/supabase';
import {
  uploadProfileAvatar,
  PROFILE_AVATAR_UPLOAD_TIMEOUT_MS,
  formatProfileAvatarFailureMessage,
} from '../lib/profileAvatar';
import { withTimeout } from '../lib/withTimeout';
import ProfileSavedSection, { ProfileSavedContentTab } from '../components/ProfileSavedSection';
import ProfileStoresSection from '../components/ProfileStoresSection';

type ProfileTab = ProfileSavedContentTab | 'stores';
const TAB_ORDER: ProfileTab[] = ['lists', 'favorites', 'stores'];
const TAB_META: Record<
  ProfileTab,
  {
    label: string;
    icon: React.ComponentProps<typeof Ionicons>['name'];
    iconOutline: React.ComponentProps<typeof Ionicons>['name'];
  }
> = {
  lists: { label: 'Lists', icon: 'bookmark', iconOutline: 'bookmark-outline' },
  favorites: { label: 'Favorites', icon: 'heart', iconOutline: 'heart-outline' },
  stores: { label: 'Stores', icon: 'storefront', iconOutline: 'storefront-outline' },
};

const MAX_USERNAME_LENGTH = 50;
const MAX_NAME_LENGTH = 100;

const PLACEHOLDER_AVATAR = require('../../assets/profile-placeholder.png');

const PROFILE_PHOTO_ERROR_TOAST_MS = 5500;

function showProfilePhotoErrorToast(title: string, message: string) {
  Toast.show({
    type: 'error',
    text1: title,
    text2: message,
    position: 'bottom',
    visibilityTime: PROFILE_PHOTO_ERROR_TOAST_MS,
  });
}

export default function ProfileScreen() {
  const { user, profile, signOut, refreshProfile } = useAuth();
  const { colors } = useTheme();
  const { width: windowWidth } = useWindowDimensions();
  const pagerRef = useRef<ScrollView>(null);
  const [measuredPagerWidth, setMeasuredPagerWidth] = useState<number | null>(null);
  const pagerWidth = measuredPagerWidth ?? windowWidth;

  const [savedTab, setSavedTab] = useState<ProfileTab>('lists');
  const [menuOpen, setMenuOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [username, setUsername] = useState(profile?.username ?? '');
  const [firstName, setFirstName] = useState(profile?.first_name ?? '');
  const [lastName, setLastName] = useState(profile?.last_name ?? '');
  const [saving, setSaving] = useState(false);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setUsername(profile?.username ?? '');
    setFirstName(profile?.first_name ?? '');
    setLastName(profile?.last_name ?? '');
  }, [profile?.username, profile?.first_name, profile?.last_name]);

  const displayName = useMemo(
    () =>
      [firstName, lastName].filter(Boolean).join(' ') ||
      username ||
      (user?.email ? user.email.split('@')[0] : '—'),
    [firstName, lastName, username, user?.email],
  );

  const usernameLine = useMemo(() => {
    const u = username.trim();
    if (u.length > 0) return `@${u}`;
    return profile?.username?.trim() ? `@${profile.username.trim()}` : null;
  }, [username, profile?.username]);

  const avatarSource = useMemo(() => {
    const url = profile?.avatar_url?.trim();
    if (url) return { uri: url };
    return PLACEHOLDER_AVATAR;
  }, [profile?.avatar_url]);

  // Re-align page only when width changes (e.g. rotation). Tab changes use goToTab / swipe end.
  useEffect(() => {
    if (pagerWidth <= 0) return;
    pagerRef.current?.scrollTo({
      x: TAB_ORDER.indexOf(savedTab) * pagerWidth,
      animated: false,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- savedTab omitted: taps/swipes should not re-trigger this snap
  }, [pagerWidth]);

  const goToTab = useCallback(
    (tab: ProfileTab) => {
      setSavedTab(tab);
      if (pagerWidth > 0) {
        pagerRef.current?.scrollTo({
          x: TAB_ORDER.indexOf(tab) * pagerWidth,
          animated: true,
        });
      }
    },
    [pagerWidth],
  );

  const onPagerScrollEnd = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (pagerWidth <= 0) return;
      const x = e.nativeEvent.contentOffset.x;
      const page = Math.round(x / pagerWidth);
      setSavedTab(TAB_ORDER[Math.min(Math.max(page, 0), TAB_ORDER.length - 1)]);
    },
    [pagerWidth],
  );

  const openEditFromMenu = () => {
    setMenuOpen(false);
    setEditOpen(true);
    setError(null);
  };

  const handleSave = async () => {
    if (!user?.id) return;
    setError(null);
    if (username.length > MAX_USERNAME_LENGTH) {
      setError(`Username must be ${MAX_USERNAME_LENGTH} characters or less.`);
      return;
    }
    if (firstName.length > MAX_NAME_LENGTH || lastName.length > MAX_NAME_LENGTH) {
      setError('Names must be 100 characters or less.');
      return;
    }
    setSaving(true);
    const { error: err } = await supabase
      .from('profiles')
      .update({
        username: username.trim() || null,
        first_name: firstName.trim() || null,
        last_name: lastName.trim() || null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', user.id);
    setSaving(false);
    if (err) {
      const dup =
        err.code === '23505' ||
        err.message?.toLowerCase().includes('duplicate') ||
        err.message?.includes('profiles_username_unique');
      if (dup) {
        setError('That username is already taken. Try another.');
      } else {
        setError(err.message);
      }
      return;
    }
    await refreshProfile();
    setEditOpen(false);
  };

  const pickProfilePhoto = async () => {
    if (!user?.id || avatarUploading) return;

    try {
      let permission: ImagePicker.MediaLibraryPermissionResponse;
      try {
        permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      } catch (e) {
        showProfilePhotoErrorToast('Photo access', formatProfileAvatarFailureMessage(e));
        return;
      }

      if (!permission.granted) {
        showProfilePhotoErrorToast(
          'Photo access needed',
          'Allow photo library access in Settings to set your profile picture.',
        );
        return;
      }

      let result: ImagePicker.ImagePickerResult;
      try {
        result = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          allowsEditing: true,
          aspect: [1, 1],
          quality: 0.85,
        });
      } catch (e) {
        showProfilePhotoErrorToast('Could not open photos', formatProfileAvatarFailureMessage(e));
        return;
      }

      if (result.canceled) return;

      const asset = result.assets?.[0];
      if (!asset?.uri?.trim()) {
        showProfilePhotoErrorToast('Could not update photo', 'No image was selected.');
        return;
      }

      setAvatarUploading(true);
      let outcome: Awaited<ReturnType<typeof uploadProfileAvatar>>;
      try {
        outcome = await withTimeout(
          uploadProfileAvatar(user.id, asset.uri, asset.mimeType ?? undefined),
          PROFILE_AVATAR_UPLOAD_TIMEOUT_MS,
          'Upload timed out. Check your connection and try again.',
        );
      } catch (e) {
        outcome = { ok: false as const, message: formatProfileAvatarFailureMessage(e) };
      } finally {
        setAvatarUploading(false);
      }

      if (!outcome.ok) {
        showProfilePhotoErrorToast('Could not update photo', outcome.message);
        return;
      }

      try {
        await refreshProfile();
      } catch (e) {
        showProfilePhotoErrorToast(
          'Photo saved',
          `Your photo was uploaded, but the app could not refresh your profile. ${formatProfileAvatarFailureMessage(e)}`,
        );
      }
    } catch (e) {
      setAvatarUploading(false);
      showProfilePhotoErrorToast('Could not update photo', formatProfileAvatarFailureMessage(e));
    }
  };

  const confirmSignOut = () => {
    Alert.alert('Sign out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out',
        style: 'destructive',
        onPress: () => {
          setMenuOpen(false);
          signOut();
        },
      },
    ]);
  };

  const s = makeStyles(colors);

  return (
    <SafeAreaView style={s.screen} edges={['top']}>
      <View style={s.topBar}>
        <View style={s.topBarSpacer} />
        <Pressable
          onPress={() => setMenuOpen(true)}
          style={s.iconButton}
          accessibilityLabel="Open profile menu"
          accessibilityRole="button"
        >
          <Ionicons name="menu" size={26} color={colors.text} />
        </Pressable>
      </View>

      <View style={s.identityBlock}>
        <Pressable
          onPress={pickProfilePhoto}
          disabled={avatarUploading}
          style={({ pressed }) => [s.avatarPressable, pressed && s.avatarPressablePressed]}
          accessibilityLabel="Change profile photo"
          accessibilityHint="Opens your photo library to choose a profile picture"
        >
          <Image
            source={avatarSource}
            style={s.avatar}
            contentFit="cover"
            transition={200}
            cachePolicy="memory-disk"
          />
          {avatarUploading ? (
            <View style={s.avatarLoadingOverlay}>
              <ActivityIndicator color={colors.inverseText} />
            </View>
          ) : (
            <View style={s.avatarBadge}>
              <Ionicons name="camera" size={16} color={colors.inverseText} />
            </View>
          )}
        </Pressable>
        <Text style={s.displayName}>{displayName}</Text>
        {usernameLine ? (
          <Text style={s.username}>{usernameLine}</Text>
        ) : (
          <Text style={s.username}>Add a username so friends can find you</Text>
        )}
        <Pressable
          onPress={openEditFromMenu}
          style={({ pressed }) => [s.editButton, pressed && s.avatarPressablePressed]}
          accessibilityRole="button"
          accessibilityLabel="Edit profile"
        >
          <Ionicons name="create-outline" size={18} color={colors.tabActive} />
          <Text style={s.editButtonText}>Edit profile</Text>
        </Pressable>
      </View>

      <View style={s.subTabRow} accessibilityRole="tablist">
        {TAB_ORDER.map(tab => {
          const selected = savedTab === tab;
          const { label, icon, iconOutline } = TAB_META[tab];
          return (
            <Pressable
              key={tab}
              onPress={() => goToTab(tab)}
              style={[s.subTab, selected && s.subTabActive]}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected }}
            >
              <Ionicons
                name={selected ? icon : iconOutline}
                size={22}
                color={selected ? colors.tabActive : colors.textSecondary}
              />
              <Text style={[s.subTabLabel, selected && s.subTabLabelActive]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>

      <View
        style={s.contentArea}
        onLayout={e => setMeasuredPagerWidth(e.nativeEvent.layout.width)}
      >
        {pagerWidth > 0 ? (
          <ScrollView
            ref={pagerRef}
            horizontal
            pagingEnabled
            keyboardDismissMode="on-drag"
            showsHorizontalScrollIndicator={false}
            nestedScrollEnabled
            onMomentumScrollEnd={onPagerScrollEnd}
            style={s.pagerScroll}
          >
            <View style={{ width: pagerWidth, flex: 1 }}>
              <ProfileSavedSection contentTab="lists" />
            </View>
            <View style={{ width: pagerWidth, flex: 1 }}>
              <ProfileSavedSection contentTab="favorites" />
            </View>
            <View style={{ width: pagerWidth, flex: 1 }}>
              <ProfileStoresSection />
            </View>
          </ScrollView>
        ) : null}
      </View>

      <Modal
        visible={menuOpen}
        animationType="slide"
        presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'}
        onRequestClose={() => setMenuOpen(false)}
      >
        <SafeAreaView style={[s.sheet, { backgroundColor: colors.background }]} edges={['top', 'bottom']}>
          <View style={s.sheetHeader}>
            <Text style={[s.sheetTitle, { color: colors.text }]}>Account</Text>
            <Pressable onPress={() => setMenuOpen(false)} style={s.iconButton}>
              <Ionicons name="close" size={28} color={colors.text} />
            </Pressable>
          </View>
          <ScrollView contentInsetAdjustmentBehavior="automatic" style={s.sheetBody}>
            <Text style={[s.sheetLabel, { color: colors.textTertiary }]}>Email</Text>
            <Text style={[s.sheetValue, { color: colors.text }]}>{user?.email ?? '—'}</Text>
            <Pressable style={s.sheetAction} onPress={openEditFromMenu}>
              <Ionicons name="create-outline" size={22} color={colors.tabActive} />
              <Text style={[s.sheetActionText, { color: colors.tabActive }]}>Edit profile</Text>
            </Pressable>
            <Pressable style={s.sheetAction} onPress={confirmSignOut}>
              <Ionicons name="log-out-outline" size={22} color={colors.error} />
              <Text style={[s.sheetActionText, { color: colors.error }]}>Sign out</Text>
            </Pressable>
          </ScrollView>
        </SafeAreaView>
      </Modal>

      <Modal
        visible={editOpen}
        animationType="slide"
        presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'}
        onRequestClose={() => !saving && setEditOpen(false)}
      >
        <SafeAreaView style={[s.sheet, { backgroundColor: colors.background }]} edges={['top', 'bottom']}>
          <View style={s.sheetHeader}>
            <Text style={[s.sheetTitle, { color: colors.text }]}>Edit profile</Text>
            <Pressable onPress={() => !saving && setEditOpen(false)} style={s.iconButton} disabled={saving}>
              <Ionicons name="close" size={28} color={colors.text} />
            </Pressable>
          </View>
          <ScrollView
            contentInsetAdjustmentBehavior="automatic"
            contentContainerStyle={s.editScrollContent}
            keyboardShouldPersistTaps="handled"
          >
            {error ? (
              <View style={s.errorBox}>
                <Text style={s.errorText}>{error}</Text>
              </View>
            ) : null}
            <TextInput
              style={[s.input, { backgroundColor: colors.inputBg, color: colors.inputText }]}
              placeholder="Username"
              placeholderTextColor={colors.textTertiary}
              value={username}
              onChangeText={setUsername}
              autoCapitalize="none"
              autoCorrect={false}
              editable={!saving}
            />
            <TextInput
              style={[s.input, { backgroundColor: colors.inputBg, color: colors.inputText }]}
              placeholder="First name"
              placeholderTextColor={colors.textTertiary}
              value={firstName}
              onChangeText={setFirstName}
              editable={!saving}
            />
            <TextInput
              style={[s.input, { backgroundColor: colors.inputBg, color: colors.inputText }]}
              placeholder="Last name"
              placeholderTextColor={colors.textTertiary}
              value={lastName}
              onChangeText={setLastName}
              editable={!saving}
            />
            <Pressable
              style={[s.saveButton, saving && s.buttonDisabled]}
              onPress={handleSave}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color={colors.inverseText} />
              ) : (
                <Text style={s.saveButtonText}>Save</Text>
              )}
            </Pressable>
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const makeStyles = (colors: ReturnType<typeof import('../context/ThemeContext').useTheme>['colors']) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.background,
    },
    topBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-end',
      paddingHorizontal: 8,
      paddingVertical: 4,
    },
    topBarSpacer: { flex: 1 },
    iconButton: { padding: 12, minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
    identityBlock: {
      alignItems: 'center',
      paddingTop: 8,
      paddingBottom: 20,
      paddingHorizontal: 24,
      gap: 8,
    },
    avatarPressable: {
      position: 'relative',
      width: 112,
      height: 112,
      borderRadius: 56,
      borderCurve: 'continuous',
      overflow: 'hidden',
    },
    avatarBadge: {
      position: 'absolute',
      right: 6,
      bottom: 6,
      width: 28,
      height: 28,
      borderRadius: 14,
      backgroundColor: colors.tabActive,
      alignItems: 'center',
      justifyContent: 'center',
    },
    editButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      minHeight: 44,
      paddingHorizontal: 16,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: colors.tabActive,
    },
    editButtonText: { fontSize: 15, fontWeight: '600', color: colors.tabActive },
    avatarPressablePressed: {
      opacity: 0.85,
    },
    avatar: {
      width: 112,
      height: 112,
      backgroundColor: colors.surfaceRaised,
    },
    avatarLoadingOverlay: {
      ...StyleSheet.absoluteFillObject,
      borderRadius: 56,
      borderCurve: 'continuous',
      backgroundColor: 'rgba(0,0,0,0.45)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    displayName: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.text,
    },
    username: {
      fontSize: 15,
      color: colors.textSecondary,
    },
    subTabRow: {
      flexDirection: 'row',
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    subTab: {
      flex: 1,
      minHeight: 56,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 2,
      paddingVertical: 6,
      borderBottomWidth: 3,
      borderBottomColor: 'transparent',
    },
    subTabActive: {
      borderBottomColor: colors.tabActive,
      backgroundColor: colors.surfaceRaised,
    },
    subTabLabel: {
      fontSize: 13,
      fontWeight: '500',
      color: colors.textSecondary,
    },
    subTabLabelActive: {
      fontWeight: '700',
      color: colors.tabActive,
    },
    contentArea: {
      flex: 1,
      backgroundColor: colors.background,
    },
    pagerScroll: {
      flex: 1,
    },
    sheet: {
      flex: 1,
    },
    sheetHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 8,
      paddingVertical: 8,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    sheetTitle: { fontSize: 20, fontWeight: '700' },
    sheetBody: { flex: 1, padding: 24 },
    sheetLabel: { fontSize: 13, marginBottom: 4 },
    sheetValue: { fontSize: 16, marginBottom: 24 },
    sheetAction: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingVertical: 16,
    },
    sheetActionText: { fontSize: 17, fontWeight: '600' },
    editScrollContent: { padding: 24, gap: 16 },
    errorBox: {
      backgroundColor: colors.errorBg,
      padding: 12,
      borderRadius: 12,
    },
    errorText: { color: colors.error, fontSize: 14 },
    input: {
      padding: 16,
      borderRadius: 12,
      fontSize: 16,
    },
    saveButton: {
      backgroundColor: colors.tabActive,
      padding: 16,
      borderRadius: 12,
      alignItems: 'center',
      marginTop: 8,
    },
    saveButtonText: { color: colors.inverseText, fontSize: 17, fontWeight: '600' },
    buttonDisabled: { opacity: 0.6 },
  });
