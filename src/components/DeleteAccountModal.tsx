import React, { useState } from 'react';
import { Text } from './AppText';
import { Dialog } from './Dialog';
import { ErrorBox, PrimaryButton, SecondaryButton, TextField } from './Form';
import { useTheme } from '../context/ThemeContext';

interface Props {
  visible: boolean;
  onClose: () => void;
  /** Deletes the account. Returns an error message, or null when the account is gone. */
  onDelete: (password: string) => Promise<string | null>;
}

/** The last step of account deletion for an account with a password. */
export default function DeleteAccountModal({ visible, onClose, onDelete }: Props) {
  const { colors } = useTheme();
  const [password, setPassword] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setPassword('');
    setError(null);
    onClose();
  };

  const close = () => {
    if (deleting) return;
    reset();
  };

  const submit = async () => {
    setError(null);
    setDeleting(true);
    const problem = await onDelete(password);
    setDeleting(false);
    if (problem) {
      setError(problem);
      return;
    }
    reset();
  };

  return (
    <Dialog
      visible={visible}
      title="Are you absolutely sure?"
      onRequestClose={close}
      buttons={[
        <SecondaryButton key="cancel" label="Cancel" onPress={close} disabled={deleting} />,
        <PrimaryButton
          key="delete"
          destructive
          label="Delete my account"
          onPress={submit}
          disabled={!password}
          loading={deleting}
        />,
      ]}
    >
      <Text style={{ color: colors.textSecondary, fontSize: 16, lineHeight: 22 }}>
        This cannot be undone. Enter your current password to delete your account.
      </Text>
      {error ? <ErrorBox message={error} /> : null}
      <TextField
        password
        placeholder="Current password"
        value={password}
        onChangeText={setPassword}
        autoCapitalize="none"
        editable={!deleting}
        accessibilityLabel="Current password"
      />
    </Dialog>
  );
}
