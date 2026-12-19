import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  loadThemePreference,
  saveThemePreference,
  resolveDark,
  THEME_PREFERENCE_KEY,
} from './themePreference';

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('themePreference', () => {
  it('defaults to system', async () => {
    expect(await loadThemePreference()).toBe('system');
  });

  it('restores a saved value', async () => {
    await saveThemePreference('dark');
    expect(await loadThemePreference()).toBe('dark');
  });

  it('ignores a garbage stored value', async () => {
    await AsyncStorage.setItem(THEME_PREFERENCE_KEY, 'purple');
    expect(await loadThemePreference()).toBe('system');
  });

  it('light and dark override the device setting; system follows it', () => {
    expect(resolveDark('light', 'dark')).toBe(false);
    expect(resolveDark('dark', 'light')).toBe(true);
    expect(resolveDark('system', 'dark')).toBe(true);
    expect(resolveDark('system', 'light')).toBe(false);
    expect(resolveDark('system', null)).toBe(false);
  });
});
