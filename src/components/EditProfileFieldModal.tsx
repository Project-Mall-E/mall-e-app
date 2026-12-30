import React, { useState, useEffect, useRef } from 'react';
import { Dialog } from './Dialog';
import { ErrorBox, PrimaryButton, SecondaryButton, TextField } from './Form';
import { useAuth } from '../context/AuthContext';
import { profileFailureText, profileStore } from '../lib/profileStore';
import { usernameError } from '../lib/username';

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
    const badUsername = field === 'username' ? usernameError(username) : null;
    if (badUsername) {
      setError(badUsername);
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
    const failure = await profileStore.save(user.id, values);
    if (failure) {
      setSaving(false);
      setError(profileFailureText(failure));
      return;
    }
    await refreshProfile(values);
    setSaving(false);
    onClose();
  };

  const saveOff = saving || !profile || !changed;
  const title = field === 'username' ? 'Edit username' : 'Edit name';
  const close = () => {
    if (!saving) onClose();
  };
  return (
    <Dialog
      visible={visible}
      title={title}
      onRequestClose={close}
      buttons={[
        <SecondaryButton key="cancel" label="Cancel" onPress={close} disabled={saving} />,
        <PrimaryButton key="save" label="Save" onPress={handleSave} disabled={saveOff} loading={saving} />,
      ]}
    >
      {error ? <ErrorBox message={error} /> : null}
      {field === 'username' ? (
        <TextField
          placeholder="Username"
          value={username}
          onChangeText={edit('username', setUsername)}
          autoCapitalize="none"
          autoCorrect={false}
          editable={!saving}
          accessibilityLabel="Username"
        />
      ) : (
        <>
          <TextField
            placeholder="First name"
            value={firstName}
            onChangeText={edit('firstName', setFirstName)}
            editable={!saving}
            accessibilityLabel="First name"
          />
          <TextField
            placeholder="Last name"
            value={lastName}
            onChangeText={edit('lastName', setLastName)}
            editable={!saving}
            accessibilityLabel="Last name"
          />
        </>
      )}
    </Dialog>
  );
}
