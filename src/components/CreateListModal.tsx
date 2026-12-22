import React, { useRef, useState } from 'react';
import { View, StyleSheet, Pressable, Modal } from 'react-native';
import { Text, TextInput, type TextInputRef } from './AppText';
import { useTheme } from '../context/ThemeContext';
import { useUser } from '../context/UserContext';

type Props = {
  visible: boolean;
  onClose: () => void;
  /** Receives the trimmed name. Not called for an empty name or one another list has. */
  onCreate: (name: string) => void;
};

const FOCUS_DELAY_MS = 100;

/** The "Create New List" dialog. */
export default function CreateListModal({ visible, onClose, onCreate }: Props) {
  const { colors } = useTheme();
  const { lists } = useUser();
  const [name, setName] = useState('');
  const inputRef = useRef<TextInputRef>(null);

  const trimmed = name.trim();
  // Names that differ only in case or outer spaces look the same on the list cards.
  const isDuplicate = lists.some(l => l.name.trim().toLowerCase() === trimmed.toLowerCase());
  const canCreate = trimmed !== '' && !isDuplicate;

  const handleCreate = () => {
    if (!canCreate) return;
    onCreate(trimmed);
    setName('');
    onClose();
  };

  const handleCancel = () => {
    setName('');
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={handleCancel}
      // Android ignores a focus request until the modal window has focus, which is shortly after
      // onShow, so autoFocus or an immediate focus leaves the keyboard closed.
      onShow={() => setTimeout(() => inputRef.current?.focus(), FOCUS_DELAY_MS)}
    >
      <View style={styles.overlay}>
        <View style={[styles.content, { backgroundColor: colors.surfaceRaised }]}>
          <Text style={[styles.title, { color: colors.text }]}>Create New List</Text>
          <TextInput
            ref={inputRef}
            style={[
              styles.input,
              { backgroundColor: colors.inputBg, color: colors.inputText, borderColor: colors.border },
            ]}
            placeholder="List name"
            placeholderTextColor={colors.textTertiary}
            value={name}
            onChangeText={setName}
            onSubmitEditing={handleCreate}
            returnKeyType="done"
          />
          {isDuplicate ? (
            <Text style={[styles.error, { color: colors.error }]} accessibilityLiveRegion="polite">
              You already have a list with this name.
            </Text>
          ) : null}
          <View style={styles.buttons}>
            <Pressable
              style={[styles.button, { backgroundColor: colors.surface }]}
              onPress={handleCancel}
              accessibilityRole="button"
            >
              <Text style={[styles.buttonText, { color: colors.text }]}>Cancel</Text>
            </Pressable>
            <Pressable
              style={[
                styles.button,
                { backgroundColor: colors.tabActive },
                !canCreate && styles.buttonDisabled,
              ]}
              onPress={handleCreate}
              disabled={!canCreate}
              accessibilityRole="button"
              accessibilityState={{ disabled: !canCreate }}
            >
              <Text style={[styles.buttonText, { color: colors.primaryText }]}>Create</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: { borderRadius: 16, padding: 24, width: '80%', maxWidth: 400 },
  title: { fontSize: 20, fontWeight: '700', marginBottom: 16 },
  input: { borderWidth: 1, borderRadius: 8, padding: 12, fontSize: 16, marginBottom: 16 },
  error: { fontSize: 14, marginTop: -8, marginBottom: 16 },
  buttons: { flexDirection: 'row', gap: 12 },
  button: { flex: 1, padding: 12, borderRadius: 8, alignItems: 'center' },
  buttonDisabled: { opacity: 0.4 },
  buttonText: { fontSize: 16, fontWeight: '600' },
});
