import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text } from './AppText';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { sizePromptKey } from '../lib/sizePromptKey';
import type { RootStackParamList } from '../types';
import { reportError } from '../lib/errorReporting';

/** Accounts made from this day on were asked for sizes while they set up their profile. */
export const SIZES_ASKED_SINCE = '2026-12-29';

/** One message on Home for an account that was never asked for its sizes. It can be closed for good. */
export default function SizePrompt() {
  const { colors } = useTheme();
  const { user, profile } = useAuth();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const userId = user?.id;
  const wanted = !!userId && !!profile?.created_at && profile.created_at < SIZES_ASKED_SINCE && !profile.size_preferences;
  // The account whose message is known not to be closed. Nothing shows until the phone is read.
  const [openFor, setOpenFor] = useState<string | null>(null);

  useEffect(() => {
    if (!wanted) return;
    let cancelled = false;
    AsyncStorage.getItem(sizePromptKey(userId))
      .then((closed) => {
        if (!cancelled && closed === null) setOpenFor(userId);
      })
      .catch((error) => reportError('Error reading the size message flag', error));
    return () => {
      cancelled = true;
    };
  }, [wanted, userId]);

  if (!wanted || openFor !== userId) return null;

  const close = () => {
    setOpenFor(null);
    AsyncStorage.setItem(sizePromptKey(userId), '1').catch((error) =>
      reportError('Error saving the size message flag', error),
    );
  };

  return (
    <View style={[styles.box, { backgroundColor: colors.accentMuted }]}>
      <Pressable
        style={styles.message}
        onPress={() => navigation.navigate('Settings')}
        accessibilityRole="button"
        accessibilityLabel="Add your sizes in Settings"
      >
        <Text style={[styles.text, { color: colors.text }]}>
          New: save your sizes. <Text style={[styles.link, { color: colors.tabActive }]}>Open Settings</Text>
        </Text>
      </Pressable>
      <Pressable onPress={close} style={styles.close} accessibilityRole="button" accessibilityLabel="Close size message">
        <Ionicons name="close" size={20} color={colors.text} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'center', borderRadius: 8, borderCurve: 'continuous', marginBottom: 8, paddingLeft: 12 },
  message: { flex: 1, minHeight: 48, justifyContent: 'center', paddingVertical: 8 },
  text: { fontSize: 14 },
  link: { fontWeight: '600' },
  close: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
});
