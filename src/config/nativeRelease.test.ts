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

  it.each(['Info.plist', 'Info-Debug.plist'])('takes the photo text of app.json into %s', (file) => {
    const { expo } = JSON.parse(read('app.json'));
    const picker = expo.plugins.find(
      (plugin: unknown) => Array.isArray(plugin) && plugin[0] === 'expo-image-picker',
    );
    const text = /<key>NSPhotoLibraryUsageDescription<\/key>\s*<string>([^<]*)<\/string>/.exec(
      read(`ios/MallE/${file}`),
    )?.[1];

    expect(text).toBe(picker[1].photosPermission);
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

// The native files are edited by hand and `expo prebuild` must not be run over them, so nothing
// copies a setting from app.json. A change to one side without the other has to fail here.
describe('app.json and the native files agree on', () => {
  const { expo } = JSON.parse(read('app.json'));
  const manifest = read('android/app/src/main/AndroidManifest.xml');
  const gradle = read('android/app/build.gradle');
  const plists = ['Info.plist', 'Info-Debug.plist'].map((file) => read(`ios/MallE/${file}`));

  const all = (text: string, pattern: RegExp) => Array.from(text.matchAll(pattern), (m) => m[1]);
  const plistString = (plist: string, key: string) =>
    new RegExp(`<key>${key}</key>\\s*<string>([^<]*)</string>`).exec(plist)?.[1];
  const plistArray = (plist: string, key: string) =>
    all(
      new RegExp(`<key>${key}</key>\\s*<array>([\\s\\S]*?)</array>`).exec(plist)?.[1] ?? '',
      /<string>([^<]*)<\/string>/g,
    );

  it('the app name', () => {
    const strings = read('android/app/src/main/res/values/strings.xml');
    expect(all(strings, /<string name="app_name">([^<]*)<\/string>/g)).toEqual([expo.name]);
    expect(all(read('android/settings.gradle'), /rootProject\.name = '([^']*)'/g)).toEqual([
      expo.name,
    ]);
    for (const plist of plists) {
      expect(plistString(plist, 'CFBundleDisplayName')).toBe(expo.name);
    }
  });

  it('the version', () => {
    expect(all(gradle, /versionName "([^"]*)"/g)).toEqual([expo.version]);
    for (const plist of plists) {
      expect(plistString(plist, 'CFBundleShortVersionString')).toBe(expo.version);
    }
  });

  it('the app id', () => {
    expect(all(gradle, /applicationId '([^']*)'/g)).toEqual([expo.android.package]);
    expect(all(gradle, /namespace '([^']*)'/g)).toEqual([expo.android.package]);
    const project = read('ios/MallE.xcodeproj/project.pbxproj');
    const ids = all(project, /PRODUCT_BUNDLE_IDENTIFIER = "?([^";]+)"?;/g);
    expect(ids).toEqual([expo.ios.bundleIdentifier, expo.ios.bundleIdentifier]);
  });

  it('the link scheme', () => {
    // Only the activity: the `queries` block above it names the schemes of other apps.
    const activity = manifest.slice(manifest.indexOf('<activity'));
    expect(all(activity, /android:scheme="([^"]*)"/g)).toEqual([expo.scheme]);
    for (const plist of plists) {
      const schemes = all(
        plist,
        /<key>CFBundleURLSchemes<\/key>\s*<array>\s*<string>([^<]*)<\/string>/g,
      );
      expect(schemes.filter((scheme) => scheme !== DEV_SCHEME)).toEqual([expo.scheme]);
    }
  });

  it('the orientation', () => {
    expect(all(manifest, /android:screenOrientation="([^"]*)"/g)).toEqual([expo.orientation]);
    const prefix: Record<string, string> = {
      portrait: 'UIInterfaceOrientationPortrait',
      landscape: 'UIInterfaceOrientationLandscape',
    };
    for (const plist of plists) {
      // The iPhone list. The iPad list also has landscape, which iPad multitasking needs.
      const orientations = plistArray(plist, 'UISupportedInterfaceOrientations');
      expect(orientations.length).toBeGreaterThan(0);
      for (const orientation of orientations) {
        expect(orientation.startsWith(prefix[expo.orientation])).toBe(true);
      }
    }
  });

  it('the interface style', () => {
    const android: Record<string, string> = {
      light: 'Theme.AppCompat.Light.NoActionBar',
      dark: 'Theme.AppCompat.NoActionBar',
      automatic: 'Theme.AppCompat.DayNight.NoActionBar',
    };
    const ios: Record<string, string> = { light: 'Light', dark: 'Dark', automatic: 'Automatic' };
    const styles = read('android/app/src/main/res/values/styles.xml');
    expect(all(styles, /<style name="AppTheme" parent="([^"]*)"/g)).toEqual([
      android[expo.userInterfaceStyle],
    ]);
    for (const plist of plists) {
      expect(plistString(plist, 'UIUserInterfaceStyle')).toBe(ios[expo.userInterfaceStyle]);
    }
  });
});
