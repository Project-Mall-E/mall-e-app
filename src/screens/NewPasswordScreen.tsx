import React, { useState } from 'react';
import Toast from 'react-native-toast-message';
import { useAuth } from '../context/AuthContext';
import { MIN_PASSWORD_LENGTH, validateNewPassword } from '../lib/passwordValidation';
import AuthLayout from '../components/AuthLayout';
import { TextField } from '../components/Form';

/** Shown after a password reset link, in place of the whole app. */
export default function NewPasswordScreen() {
  const { user, saveNewPassword, abandonPasswordReset } = useAuth();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const clearingError = (setValue: (value: string) => void) => (value: string) => {
    setValue(value);
    setError(null);
  };

  const handleSave = async () => {
    const problem = validateNewPassword(password, confirm);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    setSaving(true);
    const result = await saveNewPassword(password);
    if (result.error) {
      setSaving(false);
      setError(result.error.message);
      return;
    }
    Toast.show({
      type: 'success',
      text1: 'Password changed',
      text2: result.othersSignedOut ? 'Your other devices were signed out.' : 'Your other devices could not be signed out.',
      position: 'bottom',
    });
  };

  const handleSignOut = async () => {
    const { error: err } = await abandonPasswordReset();
    if (err) setError(err.message);
  };

  return (
    <AuthLayout
      title="Choose a new password"
      subtitle={`For ${user?.email ?? 'your account'}. Use at least ${MIN_PASSWORD_LENGTH} characters.`}
      error={error}
      buttonLabel="Save new password"
      onSubmit={handleSave}
      loading={saving}
      secondary={{ label: 'Sign out', onPress: handleSignOut }}
    >
      <TextField
        password
        placeholder="New password"
        value={password}
        onChangeText={clearingError(setPassword)}
        autoCapitalize="none"
        autoCorrect={false}
        editable={!saving}
      />
      <TextField
        password
        placeholder="Confirm new password"
        value={confirm}
        onChangeText={clearingError(setConfirm)}
        autoCapitalize="none"
        autoCorrect={false}
        editable={!saving}
      />
    </AuthLayout>
  );
}
