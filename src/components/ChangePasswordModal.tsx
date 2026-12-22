import React, { useState } from 'react';
import {
  View,
  StyleSheet,
  Pressable,
  ActivityIndicator,
  Modal,
  ScrollView,
  Platform,
} from 'react-native';
import { Text, TextInput } from './AppText';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';
import { useTheme } from '../context/ThemeContext';
import { validateNewPassword } from '../lib/passwordValidation';
import { changePassword } from '../lib/accountDeletion';

interface Props {
  visible: boolean;
  onClose: () => void;
}

export default function ChangePasswordModal({ visible, onClose }: Props) {
  const { colors } = useTheme();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    if (saving) return;
    setPassword('');
    setConfirm('');
    setError(null);
    onClose();
  };

  const submit = async () => {
    const problem = validateNewPassword(password, confirm);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    setSaving(true);
    const result = await changePassword(password);
    setSaving(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    Toast.show({ type: 'success', text1: 'Password changed', position: 'bottom' });
    close();
  };

  const s = styles(colors);
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : 'fullScreen'}
      onRequestClose={close}
    >
      <SafeAreaView style={[s.sheet, { backgroundColor: colors.background }]} edges={['top', 'bottom']}>
        <View style={s.header}>
          <Text style={[s.title, { color: colors.text }]}>Change password</Text>
          <Pressable
            onPress={close}
            style={s.iconButton}
            disabled={saving}
            accessibilityLabel="Close"
            accessibilityRole="button"
          >
            <Ionicons name="close" size={28} color={colors.text} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
          {error ? (
            <View style={s.errorBox} accessibilityRole="alert">
              <Text style={s.errorText}>{error}</Text>
            </View>
          ) : null}
          <TextInput
            style={[s.input, { backgroundColor: colors.inputBg, color: colors.inputText }]}
            placeholder="New password"
            placeholderTextColor={colors.textTertiary}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            editable={!saving}
            accessibilityLabel="New password"
          />
          <TextInput
            style={[s.input, { backgroundColor: colors.inputBg, color: colors.inputText }]}
            placeholder="Confirm new password"
            placeholderTextColor={colors.textTertiary}
            value={confirm}
            onChangeText={setConfirm}
            secureTextEntry
            autoCapitalize="none"
            editable={!saving}
            accessibilityLabel="Confirm new password"
          />
          <Pressable
            style={[s.button, saving && s.disabled]}
            onPress={submit}
            disabled={saving}
            accessibilityRole="button"
            accessibilityLabel="Update password"
          >
            {saving ? (
              <ActivityIndicator color={colors.primaryText} />
            ) : (
              <Text style={s.buttonText}>Update password</Text>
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
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 8,
      paddingVertical: 8,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    title: { fontSize: 20, fontWeight: '700', paddingLeft: 8 },
    iconButton: { padding: 12, minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
    content: { padding: 24, gap: 16 },
    errorBox: { backgroundColor: colors.errorBg, padding: 12, borderRadius: 12 },
    errorText: { color: colors.error, fontSize: 14 },
    input: { padding: 16, borderRadius: 12, fontSize: 16 },
    button: {
      backgroundColor: colors.tabActive,
      padding: 16,
      borderRadius: 12,
      alignItems: 'center',
      marginTop: 8,
    },
    buttonText: { color: colors.primaryText, fontSize: 17, fontWeight: '600' },
    disabled: { opacity: 0.6 },
  });
