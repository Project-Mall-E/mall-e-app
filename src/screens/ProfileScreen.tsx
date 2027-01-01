// src/screens/ProfileScreen.tsx
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  View,
  StyleSheet,
  Pressable,
  ActivityIndicator,
  Platform,
  ScrollView,
  type ScrollViewInstance,
  useWindowDimensions,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from 'react-native';
import { Text } from '../components/AppText';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import Toast from 'react-native-toast-message';
import { SafeAreaView } from 'react-native-safe-area-context';
import ScreenHeader from '../navigation/ScreenHeader';
import { Ionicons } from '@expo/vector-icons';
import { useIsFocused, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../types';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useIsSignedOut } from '../context/UserContext';
import GuestProfileScreen from './GuestProfileScreen';
import {
  uploadProfileAvatar,
  PROFILE_AVATAR_UPLOAD_TIMEOUT_MS,
  formatProfileAvatarFailureMessage,
} from '../lib/profileAvatar';
import { withTimeout } from '../lib/withTimeout';
import ProfileSavedSection, { ProfileSavedContentTab } from '../components/ProfileSavedSection';
import ProfileStoresSection from '../components/ProfileStoresSection';
import UnderlineTabs from '../components/UnderlineTabs';
import { markBadgeSeen, useNewStores } from '../hooks/useNewStores';

type ProfileTab = ProfileSavedContentTab | 'stores';
const TABS = [
  { key: 'lists', label: 'Lists' },
  { key: 'favorites', label: 'Favorites' },
  { key: 'stores', label: 'Stores' },
] as const satisfies readonly { key: ProfileTab; label: string }[];
const TAB_ORDER: ProfileTab[] = TABS.map(t => t.key);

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
  return useIsSignedOut() ? <GuestProfileScreen /> : <AccountProfileScreen />;
}

function AccountProfileScreen() {
  const { user, profile, refreshProfile } = useAuth();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { colors } = useTheme();
  const { width: windowWidth } = useWindowDimensions();
  const pagerRef = useRef<ScrollViewInstance>(null);
  const [measuredPagerWidth, setMeasuredPagerWidth] = useState<number | null>(null);
  const pagerWidth = measuredPagerWidth ?? windowWidth;

  const [savedTab, setSavedTab] = useState<ProfileTab>('lists');
  const [username, setUsername] = useState(profile?.username ?? '');
  const [firstName, setFirstName] = useState(profile?.first_name ?? '');
  const [lastName, setLastName] = useState(profile?.last_name ?? '');
  const [avatarUploading, setAvatarUploading] = useState(false);

  const { hasNewStores } = useNewStores();
  const focused = useIsFocused();
  // A tap and a swipe both change the selected tab.
  useEffect(() => {
    if (focused && savedTab === 'stores' && hasNewStores) markBadgeSeen();
  }, [focused, savedTab, hasNewStores]);
  const tabs = useMemo(
    () => TABS.map(tab => (tab.key === 'stores' && hasNewStores ? { ...tab, badge: 'new stores' } : tab)),
    [hasNewStores],
  );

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

  const pickProfilePhoto = async () => {
    if (!user?.id || avatarUploading) return;

    try {
      // Android's system photo picker needs no permission, and the app declares no storage one.
      if (Platform.OS !== 'android') {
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

      await refreshProfile({ avatar_url: outcome.publicUrl });
    } catch (e) {
      setAvatarUploading(false);
      showProfilePhotoErrorToast('Could not update photo', formatProfileAvatarFailureMessage(e));
    }
  };

  const s = makeStyles(colors);

  return (
    <SafeAreaView style={s.screen} edges={['top']}>
      <ScreenHeader
        title="Profile"
        right={
          <Pressable
            onPress={() => navigation.navigate('Settings')}
            style={s.iconButton}
            accessibilityLabel="Open settings"
            accessibilityRole="button"
          >
            <Ionicons name="menu" size={26} color={colors.text} />
          </Pressable>
        }
      />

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
              <Ionicons name="camera" size={16} color={colors.primaryText} />
            </View>
          )}
        </Pressable>
        <Text style={s.displayName}>{displayName}</Text>
        {usernameLine ? (
          <Text style={s.username}>{usernameLine}</Text>
        ) : (
          <Pressable
            onPress={() => navigation.navigate('Settings')}
            accessibilityRole="button"
            accessibilityLabel="Add a username in Settings"
          >
            <Text style={s.username}>Add a username to show on your profile</Text>
          </Pressable>
        )}
      </View>

      <View style={s.tabRow}>
        <UnderlineTabs tabs={tabs} selected={savedTab} onSelect={goToTab} testIDPrefix="profile-tab" />
      </View>

      <View
        style={s.contentArea}
        testID="profile-pager"
        onLayout={e => setMeasuredPagerWidth(e.nativeEvent.layout.width)}
      >
        {pagerWidth > 0 ? (
          <ScrollView
            ref={pagerRef}
            testID="profile-pager-scroll"
            horizontal
            pagingEnabled
            keyboardDismissMode="on-drag"
            keyboardShouldPersistTaps="handled"
            showsHorizontalScrollIndicator={false}
            nestedScrollEnabled
            onMomentumScrollEnd={onPagerScrollEnd}
            style={s.pagerScroll}
          >
            <View style={{ width: pagerWidth, flex: 1 }}>
              <ProfileSavedSection contentTab="lists" paneVisible={savedTab === 'lists'} />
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
    </SafeAreaView>
  );
}

const makeStyles = (colors: ReturnType<typeof import('../context/ThemeContext').useTheme>['colors']) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.background,
    },
    // Pulled out so the icon, not its touch area, sits on the side margin.
    iconButton: { width: 48, height: 48, marginRight: -11, alignItems: 'center', justifyContent: 'center' },
    identityBlock: {
      alignItems: 'center',
      paddingTop: 8,
      paddingBottom: 12,
      paddingHorizontal: 16,
      gap: 4,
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
    avatarPressablePressed: {
      opacity: 0.85,
    },
    avatar: {
      width: 112,
      height: 112,
      backgroundColor: colors.surface,
    },
    avatarLoadingOverlay: {
      ...StyleSheet.absoluteFill,
      borderRadius: 56,
      borderCurve: 'continuous',
      backgroundColor: 'rgba(0,0,0,0.45)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    displayName: {
      marginTop: 8,
      textAlign: 'center',
      fontSize: 22,
      fontWeight: '600',
      color: colors.text,
    },
    username: {
      textAlign: 'center',
      fontSize: 15,
      color: colors.textSecondary,
    },
    tabRow: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    contentArea: {
      flex: 1,
      backgroundColor: colors.background,
    },
    pagerScroll: {
      flex: 1,
    },
  });
