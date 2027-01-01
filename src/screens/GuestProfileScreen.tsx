// The Profile tab of a signed-out user: what an account gives, how to get one, and the settings
// that need none.
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Text } from '../components/AppText';
import { PrimaryButton, SecondaryButton } from '../components/Form';
import GeneralSettings from '../components/GeneralSettings';
import SettingsRow from '../components/SettingsRow';
import ScreenHeader from '../navigation/ScreenHeader';
import { useAccountRequest, type AccountAction } from '../context/AccountRequestContext';
import { useTheme } from '../context/ThemeContext';
import type { RootStackParamList } from '../types';

const BENEFITS = [
  { icon: 'heart-outline', label: 'Save your favorites', action: { kind: 'join' } },
  { icon: 'list-outline', label: 'Make lists', action: { kind: 'lists' } },
  { icon: 'storefront-outline', label: 'Follow stores', action: { kind: 'join' } },
  { icon: 'resize-outline', label: 'Shopping profile', action: { kind: 'shoppingProfile' } },
] as const satisfies readonly { icon: string; label: string; action: AccountAction }[];

export default function GuestProfileScreen() {
  const { colors } = useTheme();
  const { ask } = useAccountRequest();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]} edges={['top']}>
      <ScreenHeader title="Profile" />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.intro}>
          <Text style={[styles.title, { color: colors.text }]}>Make Mall-E yours</Text>
          <Text style={[styles.hint, { color: colors.textSecondary }]}>
            A free account keeps what you like and shows it on any phone.
          </Text>
        </View>

        <View style={styles.benefits}>
          {BENEFITS.map((benefit) => (
            <SettingsRow
              key={benefit.label}
              icon={benefit.icon}
              label={benefit.label}
              chevron
              onPress={() => ask(benefit.action)}
            />
          ))}
        </View>

        <View style={styles.buttons}>
          <PrimaryButton label="Create account" onPress={() => navigation.navigate('Account', { start: 'SignUp' })} />
          <SecondaryButton label="Sign in" onPress={() => navigation.navigate('Account', { start: 'SignIn' })} />
        </View>

        <GeneralSettings />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingBottom: 32 },
  intro: { paddingHorizontal: 16, paddingTop: 16, gap: 4 },
  title: { fontSize: 20, fontWeight: '600' },
  hint: { fontSize: 15, lineHeight: 21 },
  benefits: { paddingHorizontal: 16, paddingTop: 12 },
  buttons: { paddingHorizontal: 16, paddingTop: 16, gap: 8 },
});
