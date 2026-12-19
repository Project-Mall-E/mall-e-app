import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  TextInput,
  ActivityIndicator,
  Modal,
  ScrollView,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { supabase } from '../lib/supabase';

const MAX_USERNAME_LENGTH = 50;
const MAX_NAME_LENGTH = 100;

interface Props {
  visible: boolean;
  onClose: () => void;
}

/** The edit-profile form, shared by the Profile and Settings screens. */
export default function EditProfileModal({ visible, onClose }: Props) {
  const { user, profile, refreshProfile } = useAuth();
  const { colors } = useTheme();
  const [username, setUsername] = useState(profile?.username ?? '');
  const [firstName, setFirstName] = useState(profile?.first_name ?? '');
  const [lastName, setLastName] = useState(profile?.last_name ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dirty = useRef({ username: false, firstName: false, lastName: false });

  // Each time the form opens it starts clean.
  useEffect(() => {
    if (visible) {
      dirty.current = { username: false, firstName: false, lastName: false };
      setError(null);
    }
  }, [visible]);

  // Follow the profile until the user types, so a late profile load fills the form
  // but never overwrites edits.
  useEffect(() => {
    if (!visible) return;
    if (!dirty.current.username) setUsername(profile?.username ?? '');
    if (!dirty.current.firstName) setFirstName(profile?.first_name ?? '');
    if (!dirty.current.lastName) setLastName(profile?.last_name ?? '');
  }, [visible, profile?.username, profile?.first_name, profile?.last_name]);

  const edit = (field: keyof typeof dirty.current, set: (v: string) => void) => (v: string) => {
    dirty.current[field] = true;
    set(v);
  };

  const handleSave = async () => {
    if (!user?.id) return;
    if (!profile) {
      setError('Your profile has not loaded yet. Close this form and try again.');
      return;
    }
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
    const { data, error: err } = await supabase
      .from('profiles')
      .update({
        username: username.trim() || null,
        first_name: firstName.trim() || null,
        last_name: lastName.trim() || null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', user.id)
      .select('id');
    if (!err && (!data || data.length === 0)) {
      setSaving(false);
      setError('Could not find your profile to update. Try again later.');
      return;
    }
    if (err) {
      setSaving(false);
      const dup =
        err.code === '23505' ||
        err.message?.toLowerCase().includes('duplicate') ||
        err.message?.includes('profiles_username_unique');
      setError(dup ? 'That username is already taken. Try another.' : err.message);
      return;
    }
    try {
      await refreshProfile();
      onClose();
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'Saved, but could not refresh your profile.');
    } finally {
      setSaving(false);
    }
  };

  const s = styles(colors);
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'}
      onRequestClose={() => !saving && onClose()}
    >
      <SafeAreaView style={[s.sheet, { backgroundColor: colors.background }]} edges={['top', 'bottom']}>
        <View style={s.sheetHeader}>
          <Text style={[s.sheetTitle, { color: colors.text }]}>Edit profile</Text>
          <Pressable
            onPress={() => !saving && onClose()}
            style={s.iconButton}
            disabled={saving}
            accessibilityLabel="Close"
            accessibilityRole="button"
          >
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
            onChangeText={edit('username', setUsername)}
            autoCapitalize="none"
            autoCorrect={false}
            editable={!saving}
          />
          <TextInput
            style={[s.input, { backgroundColor: colors.inputBg, color: colors.inputText }]}
            placeholder="First name"
            placeholderTextColor={colors.textTertiary}
            value={firstName}
            onChangeText={edit('firstName', setFirstName)}
            editable={!saving}
          />
          <TextInput
            style={[s.input, { backgroundColor: colors.inputBg, color: colors.inputText }]}
            placeholder="Last name"
            placeholderTextColor={colors.textTertiary}
            value={lastName}
            onChangeText={edit('lastName', setLastName)}
            editable={!saving}
          />
          <Pressable
            style={[s.saveButton, (saving || !profile) && s.buttonDisabled]}
            onPress={handleSave}
            disabled={saving || !profile}
            accessibilityRole="button"
            accessibilityLabel="Save"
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
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    sheet: { flex: 1 },
    sheetHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 8,
      paddingVertical: 8,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    sheetTitle: { fontSize: 20, fontWeight: '700', paddingLeft: 8 },
    iconButton: { padding: 12, minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
    editScrollContent: { padding: 24, gap: 16 },
    errorBox: { backgroundColor: colors.errorBg, padding: 12, borderRadius: 12 },
    errorText: { color: colors.error, fontSize: 14 },
    input: { padding: 16, borderRadius: 12, fontSize: 16 },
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
