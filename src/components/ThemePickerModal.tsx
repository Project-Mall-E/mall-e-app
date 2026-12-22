import React from 'react';
import { Dialog, DialogOption } from './Dialog';
import { useTheme } from '../context/ThemeContext';
import { ThemePreference, THEME_PREFERENCES } from '../lib/themePreference';

export const THEME_LABELS: Record<ThemePreference, string> = {
  system: 'System',
  light: 'Light',
  dark: 'Dark',
};

interface Props {
  visible: boolean;
  onClose: () => void;
}

export default function ThemePickerModal({ visible, onClose }: Props) {
  const { themePreference, setThemePreference } = useTheme();
  return (
    <Dialog visible={visible} title="Theme" onRequestClose={onClose} backdropLabel="Close theme picker">
      {THEME_PREFERENCES.map(option => (
        <DialogOption
          key={option}
          label={THEME_LABELS[option]}
          selected={option === themePreference}
          onPress={() => {
            setThemePreference(option);
            onClose();
          }}
        />
      ))}
    </Dialog>
  );
}
