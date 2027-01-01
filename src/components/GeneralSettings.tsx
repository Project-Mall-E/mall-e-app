// The settings that need no account: theme, help and the legal pages.
import React, { useState } from 'react';
import { Linking } from 'react-native';
import Constants from 'expo-constants';
import Toast from 'react-native-toast-message';
import { useTheme } from '../context/ThemeContext';
import SettingsSection from './SettingsSection';
import SettingsRow from './SettingsRow';
import ThemePickerModal, { THEME_LABELS } from './ThemePickerModal';
import { SUPPORT_EMAIL, TERMS_URL, PRIVACY_URL } from '../config/appLinks';

async function openUrl(url: string, failTitle: string) {
  try {
    await Linking.openURL(url);
  } catch {
    Toast.show({
      type: 'error',
      text1: failTitle,
      text2: 'No app on this device can open that link.',
      position: 'bottom',
      visibilityTime: 5500,
    });
  }
}

export default function GeneralSettings() {
  const { themePreference } = useTheme();
  const [themeOpen, setThemeOpen] = useState(false);
  const version = Constants.expoConfig?.version ?? '—';

  return (
    <>
      <SettingsSection title="Appearance">
        <SettingsRow
          icon="contrast-outline"
          label="Theme"
          value={THEME_LABELS[themePreference]}
          chevron
          onPress={() => setThemeOpen(true)}
        />
      </SettingsSection>

      <SettingsSection title="Help and about">
        <SettingsRow
          icon="help-buoy-outline"
          label="Contact support"
          chevron
          onPress={() => openUrl(`mailto:${SUPPORT_EMAIL}`, 'Could not open email')}
        />
        <SettingsRow
          icon="document-text-outline"
          label="Terms of Service"
          chevron
          onPress={() => openUrl(TERMS_URL, 'Could not open link')}
        />
        <SettingsRow
          icon="shield-checkmark-outline"
          label="Privacy Policy"
          chevron
          onPress={() => openUrl(PRIVACY_URL, 'Could not open link')}
        />
        <SettingsRow icon="information-circle-outline" label="Version" value={version} />
      </SettingsSection>

      <ThemePickerModal visible={themeOpen} onClose={() => setThemeOpen(false)} />
    </>
  );
}
