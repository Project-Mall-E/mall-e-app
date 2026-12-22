import React, { useState } from 'react';
import { Dialog } from './Dialog';
import { ErrorBox, PrimaryButton, SecondaryButton, TextField } from './Form';
import Toast from 'react-native-toast-message';
import { validateNewPassword } from '../lib/passwordValidation';
import { changePassword } from '../lib/accountDeletion';

interface Props {
  visible: boolean;
  onClose: () => void;
}

export default function ChangePasswordModal({ visible, onClose }: Props) {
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

  return (
    <Dialog
      visible={visible}
      title="Change password"
      onRequestClose={close}
      buttons={[
        <SecondaryButton key="cancel" label="Cancel" onPress={close} disabled={saving} />,
        <PrimaryButton key="update" label="Update password" onPress={submit} loading={saving} />,
      ]}
    >
      {error ? <ErrorBox message={error} /> : null}
      <TextField
        password
        placeholder="New password"
        value={password}
        onChangeText={setPassword}
        autoCapitalize="none"
        editable={!saving}
        accessibilityLabel="New password"
      />
      <TextField
        password
        placeholder="Confirm new password"
        value={confirm}
        onChangeText={setConfirm}
        autoCapitalize="none"
        editable={!saving}
        accessibilityLabel="Confirm new password"
      />
    </Dialog>
  );
}
