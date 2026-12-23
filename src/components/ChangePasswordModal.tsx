import React, { useState } from 'react';
import { Dialog } from './Dialog';
import { ErrorBox, PrimaryButton, SecondaryButton, TextField } from './Form';
import Toast from 'react-native-toast-message';
import { validateNewPassword } from '../lib/passwordValidation';
import { changePassword } from '../lib/accountDeletion';

interface Props {
  visible: boolean;
  email: string;
  onClose: () => void;
}

export default function ChangePasswordModal({ visible, email, onClose }: Props) {
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setCurrent('');
    setPassword('');
    setConfirm('');
    setError(null);
    onClose();
  };

  const close = () => {
    if (saving) return;
    reset();
  };

  const submit = async () => {
    const problem = current ? validateNewPassword(password, confirm) : 'Enter your current password.';
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    setSaving(true);
    const result = await changePassword(email, current, password);
    setSaving(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    Toast.show({
      type: 'success',
      text1: 'Password changed',
      text2:
        result.othersSignedOut === false
          ? 'Your other devices could not be signed out.'
          : 'Your other devices were signed out.',
      position: 'bottom',
    });
    // `saving` is still true in this closure, so close() would do nothing.
    reset();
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
        placeholder="Current password"
        value={current}
        onChangeText={setCurrent}
        autoCapitalize="none"
        editable={!saving}
        accessibilityLabel="Current password"
      />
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
