import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  StyleSheet,
  Pressable,
  ActivityIndicator,
  Modal,
  KeyboardAvoidingView,
  ScrollView,
  Platform,
} from 'react-native';
import { Text, TextInput } from './AppText';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { supabase } from '../lib/supabase';

export const MAX_USERNAME_LENGTH = 50;
export const MAX_NAME_LENGTH = 100;

export type ProfileField = 'name' | 'username';

interface Props {
  visible: boolean;
  field: ProfileField;
  onClose: () => void;
}

/** A small dialog that edits one part of the profile: the name, or the username. */
export default function EditProfileFieldModal({ visible, field, onClose }: Props) {
  const { user, profile, refreshProfile } = useAuth();
  const { colors } = useTheme();
  const [username, setUsername] = useState(profile?.username ?? '');
  const [firstName, setFirstName] = useState(profile?.first_name ?? '');
  const [lastName, setLastName] = useState(profile?.last_name ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dirty = useRef({ username: false, firstName: false, lastName: false });

  // Each time the dialog opens it starts clean.
  useEffect(() => {
    if (visible) {
      dirty.current = { username: false, firstName: false, lastName: false };
      setError(null);
    }
  }, [visible, field]);

  // Follow the profile until the user types, so a late profile load fills the form
  // but never overwrites edits.
  useEffect(() => {
    if (!visible) return;
    if (!dirty.current.username) setUsername(profile?.username ?? '');
    if (!dirty.current.firstName) setFirstName(profile?.first_name ?? '');
    if (!dirty.current.lastName) setLastName(profile?.last_name ?? '');
  }, [visible, profile?.username, profile?.first_name, profile?.last_name]);

  const edit = (key: keyof typeof dirty.current, set: (v: string) => void) => (v: string) => {
    dirty.current[key] = true;
    set(v);
  };

  const changed =
    field === 'username'
      ? username.trim() !== (profile?.username ?? '').trim()
      : firstName.trim() !== (profile?.first_name ?? '').trim() ||
        lastName.trim() !== (profile?.last_name ?? '').trim();

  const handleSave = async () => {
    if (!user?.id) return;
    if (!profile) {
      setError('Your profile has not loaded yet. Close this and try again.');
      return;
    }
    setError(null);
    if (field === 'username' && username.length > MAX_USERNAME_LENGTH) {
      setError(`Username must be ${MAX_USERNAME_LENGTH} characters or less.`);
      return;
    }
    if (field === 'name' && (firstName.length > MAX_NAME_LENGTH || lastName.length > MAX_NAME_LENGTH)) {
      setError('Names must be 100 characters or less.');
      return;
    }
    const values =
      field === 'username'
        ? { username: username.trim() || null }
        : { first_name: firstName.trim() || null, last_name: lastName.trim() || null };
    setSaving(true);
    const { data, error: err } = await supabase
      .from('profiles')
      .update({ ...values, updated_at: new Date().toISOString() })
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
  const inputStyle = [s.input, { backgroundColor: colors.inputBg, color: colors.inputText }];
  const saveOff = saving || !profile || !changed;
  const title = field === 'username' ? 'Edit username' : 'Edit name';
  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      onRequestClose={() => !saving && onClose()}
    >
      <KeyboardAvoidingView
        style={s.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          style={[s.dialog, { backgroundColor: colors.background }]}
          contentContainerStyle={s.dialogContent}
          keyboardShouldPersistTaps="handled"
          bounces={false}
        >
          <Text style={[s.title, { color: colors.text }]} accessibilityRole="header">
            {title}
          </Text>
          {error ? (
            <View style={s.errorBox} accessibilityRole="alert">
              <Text style={s.errorText}>{error}</Text>
            </View>
          ) : null}
          {field === 'username' ? (
            <TextInput
              style={inputStyle}
              placeholder="Username"
              placeholderTextColor={colors.textTertiary}
              value={username}
              onChangeText={edit('username', setUsername)}
              autoCapitalize="none"
              autoCorrect={false}
              editable={!saving}
              accessibilityLabel="Username"
            />
          ) : (
            <>
              <TextInput
                style={inputStyle}
                placeholder="First name"
                placeholderTextColor={colors.textTertiary}
                value={firstName}
                onChangeText={edit('firstName', setFirstName)}
                editable={!saving}
                accessibilityLabel="First name"
              />
              <TextInput
                style={inputStyle}
                placeholder="Last name"
                placeholderTextColor={colors.textTertiary}
                value={lastName}
                onChangeText={edit('lastName', setLastName)}
                editable={!saving}
                accessibilityLabel="Last name"
              />
            </>
          )}
          <View style={s.actions}>
            <Pressable
              style={s.cancelButton}
              onPress={() => !saving && onClose()}
              disabled={saving}
              accessibilityRole="button"
              accessibilityLabel="Cancel"
            >
              <Text style={[s.cancelText, { color: colors.text }]}>Cancel</Text>
            </Pressable>
            <Pressable
              style={[s.saveButton, saveOff && s.buttonDisabled]}
              onPress={handleSave}
              disabled={saveOff}
              accessibilityRole="button"
              accessibilityLabel="Save"
              accessibilityState={{ disabled: saveOff }}
            >
              {saving ? (
                <ActivityIndicator color={colors.primaryText} />
              ) : (
                <Text style={s.saveButtonText}>Save</Text>
              )}
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = (colors: ReturnType<typeof useTheme>['colors']) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      justifyContent: 'center',
      padding: 24,
      backgroundColor: 'rgba(0,0,0,0.5)',
    },
    dialog: { borderRadius: 16, flexGrow: 0 },
    dialogContent: { padding: 20, gap: 14 },
    title: { fontSize: 20, fontWeight: '700' },
    errorBox: { backgroundColor: colors.errorBg, padding: 12, borderRadius: 12 },
    errorText: { color: colors.error, fontSize: 14 },
    input: { padding: 14, borderRadius: 12, fontSize: 16 },
    actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 12, marginTop: 4 },
    cancelButton: {
      minHeight: 48,
      paddingHorizontal: 20,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: colors.border,
    },
    cancelText: { fontSize: 16, fontWeight: '600' },
    saveButton: {
      minHeight: 48,
      minWidth: 96,
      paddingHorizontal: 20,
      backgroundColor: colors.tabActive,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    saveButtonText: { color: colors.primaryText, fontSize: 16, fontWeight: '600' },
    buttonDisabled: { opacity: 0.5 },
  });
