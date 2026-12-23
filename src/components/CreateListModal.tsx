import React, { useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import { Text, type TextInputRef } from './AppText';
import { Dialog } from './Dialog';
import { PrimaryButton, SecondaryButton, TextField } from './Form';
import { useTheme } from '../context/ThemeContext';
import { useUserSelector } from '../context/UserContext';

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
  const lists = useUserSelector((values) => values.lists);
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
    <Dialog
      visible={visible}
      title="Create New List"
      onRequestClose={handleCancel}
      // Android ignores a focus request until the modal window has focus, which is shortly after
      // onShow, so autoFocus or an immediate focus leaves the keyboard closed.
      onShow={() => setTimeout(() => inputRef.current?.focus(), FOCUS_DELAY_MS)}
      buttons={[
        <SecondaryButton key="cancel" label="Cancel" onPress={handleCancel} />,
        <PrimaryButton key="create" label="Create" onPress={handleCreate} disabled={!canCreate} />,
      ]}
    >
      <TextField
        ref={inputRef}
        placeholder="List name"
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
    </Dialog>
  );
}

const styles = StyleSheet.create({
  error: { fontSize: 14 },
});
