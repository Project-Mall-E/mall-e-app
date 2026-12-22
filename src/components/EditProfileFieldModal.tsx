import React, { useState, useEffect, useRef } from 'react';
import { Dialog } from './Dialog';
import { ErrorBox, PrimaryButton, SecondaryButton, TextField } from './Form';
import { useAuth } from '../context/AuthContext';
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
