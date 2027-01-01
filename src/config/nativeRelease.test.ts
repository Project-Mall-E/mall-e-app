/**
 * The committed native projects are what gets built, so read them directly: release
 * files must hold no development features, and debug files must keep what Metro needs.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

const read = (path: string) => readFileSync(join(__dirname, '../..', path), 'utf8');

const DEV_SCHEME = 'exp+mall-e-app';
const AUTH_SCHEME = 'com.celestialdragonfly.malle';
const DEV_PLIST_KEYS = [
  DEV_SCHEME,
  'NSAllowsLocalNetworking',
  'NSBonjourServices',
  'NSLocalNetworkUsageDescription',
];

describe('Android release build', () => {
  const main = read('android/app/src/main/AndroidManifest.xml');

  it('keeps the sign-in link and no development scheme or overlay permission', () => {
    expect(main).toContain(`android:scheme="${AUTH_SCHEME}"`);
    expect(main).not.toContain(DEV_SCHEME);
    expect(main).not.toContain('SYSTEM_ALERT_WINDOW');
  });

  it.each(['READ_EXTERNAL_STORAGE', 'WRITE_EXTERNAL_STORAGE'])('removes %s', (name) => {
    expect(main).toContain(`android:name="android.permission.${name}" tools:node="remove"/>`);
  });

  it.each(['debug', 'debugOptimized'])('keeps the development features in %s', (variant) => {
    const manifest = read(`android/app/src/${variant}/AndroidManifest.xml`);
    expect(manifest).toContain(`android:scheme="${DEV_SCHEME}"`);
    expect(manifest).toContain('SYSTEM_ALERT_WINDOW');
    expect(manifest).toContain('android:usesCleartextTraffic="true"');
  });

  it('never signs a release with the debug key', () => {
    const gradle = read('android/app/build.gradle');
    const release = gradle.slice(gradle.indexOf('buildTypes {'));
    expect(release).toContain('signingConfig signingConfigs.release');
    expect(release.match(/signingConfig signingConfigs\.debug/g)).toHaveLength(1);
  });
});

describe('iOS release build', () => {
  const release = read('ios/MallE/Info.plist');
  const debug = read('ios/MallE/Info-Debug.plist');

  it.each(DEV_PLIST_KEYS)('has %s in the debug Info.plist only', (key) => {
    expect(debug).toContain(key);
    expect(release).not.toContain(key);
  });

  // Two files can drift apart. A new key belongs in both.
  it('differs from the debug Info.plist only by development keys', () => {
    const lines = (plist: string) => plist.split('\n').map((line) => line.trim());
    const keys = (plist: string) => lines(plist).filter((line) => line.startsWith('<key>'));
    const devOnly = ['NSAllowsLocalNetworking', 'NSBonjourServices', 'NSLocalNetworkUsageDescription'];
    // The development scheme sits in its own URL type, hence the two extra lines.
    const extra = ['<key>CFBundleURLSchemes</key>', ...devOnly.map((key) => `<key>${key}</key>`)];

    const remaining = keys(debug);
    for (const key of extra) remaining.splice(remaining.indexOf(key), 1);
    expect(remaining.sort()).toEqual(keys(release).sort());
    expect(release).toContain(AUTH_SCHEME);
  });

  // The native files are edited by hand, so nothing else copies these settings from app.json.
  it.each(['Info.plist', 'Info-Debug.plist'])('takes the settings of app.json into %s', (file) => {
    const { expo } = JSON.parse(read('app.json'));
    const picker = expo.plugins.find(
      (plugin: unknown) => Array.isArray(plugin) && plugin[0] === 'expo-image-picker',
    );
    const styles: Record<string, string> = { light: 'Light', dark: 'Dark', automatic: 'Automatic' };
    const value = (key: string) =>
      new RegExp(`<key>${key}</key>\\s*<string>([^<]*)</string>`).exec(
        read(`ios/MallE/${file}`),
      )?.[1];

    expect(value('NSPhotoLibraryUsageDescription')).toBe(picker[1].photosPermission);
    expect(value('UIUserInterfaceStyle')).toBe(styles[expo.userInterfaceStyle]);
  });

  it('points only the Debug configuration at the debug Info.plist', () => {
    const project = read('ios/MallE.xcodeproj/project.pbxproj');
    const configs = project.split('isa = XCBuildConfiguration;').slice(1);
    const plists = configs.flatMap((config) => {
      const name = /name = (\w+);/.exec(config)?.[1];
      const plist = /INFOPLIST_FILE = "?([^";]+)"?;/.exec(config)?.[1];
      return plist ? [[name, plist]] : [];
    });
    expect(plists).toEqual([
      ['Debug', 'MallE/Info-Debug.plist'],
      ['Release', 'MallE/Info.plist'],
    ]);
  });
});
