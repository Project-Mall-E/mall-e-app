
# Mall-E Mobile App

A React Native mobile shopping app that displays products from multiple clothing stores with features for subscriptions, favorites, and custom lists.

## Features

- **Authentication**: Email/password sign-up and sign-in via Supabase; sign-in with an emailed link; email confirmation; profile (username, first name, last name) stored in a secure `profiles` table
- **Home Screen**: View products from stores you're subscribed to
- **Browsing without an account**: Home, Explore, Search, Stores, the product page and "Shop now" work signed out. Saving, following, lists and the shopping profile ask the user to sign in, and finish the action afterwards
- **Explore Screen**: Discover products in a full-screen feed, one product per page. A filter button lets you pick stores
- **Search Tab**: Search across **stores** and **products**; subscribe to stores from results
- **Favorites and lists**: Save products and organize them into custom lists. They live in the Profile tab, under the Lists, Favorites and Stores sections. Favorites, lists and followed stores are kept in the account, with a copy on the phone, and show the current catalog price
- **Profile**: View and edit your profile; sign out
- **Product Details**: View detailed product information and open store links
- **Store Subscriptions**: Subscribe/unsubscribe from stores to personalize your feed

## Prerequisites

Before you begin, make sure you have these installed:

### Required for Everyone:
- **Node.js** (22.13 or higher on 22, or 24.3 or higher; this is what the React Native version in use needs): [Download here](https://nodejs.org/)
- **Git**: [Download here](https://git-scm.com/)

### For native iOS/Android (Expo Developer Builds):
This app uses **Expo Developer Builds** (a custom dev client), not Expo Go. You need native tooling to build and run on device or simulator:
- **iOS**: Mac with [Xcode](https://developer.apple.com/xcode/) (for simulator or device)
- **Android**: [Android Studio](https://developer.android.com/studio) with SDK and an emulator or physical device

    
## Quick start (run the project)

```bash
cd mall-e-app        # the folder name is mall-e-app if you cloned with the default name
npm ci               # Install the locked dependencies
npm run web          # Run in browser (no native setup required)
# Or for native:
npx expo run:ios     # Build and run on iOS simulator (Mac only)
npx expo run:android # Build and run on Android emulator
```

See [Setup Instructions](#setup-instructions) and [Step 3: Run the App](#step-3-run-the-app) for full steps (including physical devices).

## Authentication & Supabase environment

The app uses **Supabase** for authentication (email/password) and for storing user profiles. You must configure a Supabase project and set local environment variables before the auth flow will work.

### Setting up your `.env` for Supabase

1. **Copy the example env file** (do not commit your real `.env`):

   ```bash
   cp .env.example .env
   ```

2. **Get your Supabase credentials** from the [Supabase Dashboard](https://supabase.com/dashboard):
   - Open your project → **Project Settings** (gear) → **API**.
   - Copy **Project URL** and **Publishable (anon) key**.  
   - Do **not** use or expose the **service_role** key in the app; it bypasses Row Level Security.

3. **Edit `.env`** and set:

   ```bash
   EXPO_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
   EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your_publishable_key_here
   ```

   Replace `YOUR_PROJECT_REF` and `your_publishable_key_here` with your actual values.

4. **Keep `.env` out of version control.** The repo already ignores `.env` and `.env.local` in `.gitignore`. Never commit real keys.

5. **Restart the dev server** after changing env vars (e.g. `npm start` or `npm run web`). Expo only reads `EXPO_PUBLIC_*` variables at build/start time.

### How authentication works

- **Sign up**: Users enter email, password, username, first name, and last name. A confirmation email is sent (if enabled in Supabase). After they open the link (which deep-links back into the app), they are signed in and a row is created in the `profiles` table via a database trigger.
- **Sign in**: Email and password; on success the app shows the main tabs (Home, Explore, Search, Profile).
- **Session**: Stored encrypted on the device and restored on app launch (see [`src/lib/sessionStorage.ts`](src/lib/sessionStorage.ts)). Deep links from confirmation emails are handled so tapping the link opens the app and completes sign-in.
- **Profile**: Stored in Supabase `profiles` with RLS so users can only read/update their own row. The Profile tab lets users edit username, first name, last name and sign out.

Supabase dashboard setup (Auth providers, redirect URLs, `profiles` table, RLS, trigger) is required for this to work; see the project’s Supabase auth flow plan for the full phased setup.

### Sign-in links

Sign in also offers an emailed link (`signInWithOtp`, no new accounts). The link works only on the phone that asked for it (PKCE). The **Magic Link** email template in the dashboard (Authentication, email templates) must contain `{{ .ConfirmationURL }}`, and the redirect URL below must be allowed.

A link that does not sign the user in shows why, with a button that sends the sign-up confirmation email again (`resend`, at most once a minute for each address) and the way back to password sign-in. Test it on Android with `adb shell am start -a android.intent.action.VIEW -d 'com.celestialdragonfly.malle://auth/callback?error=access_denied&error_code=otp_expired'`.

### Password reset

**Forgot password?** on Sign in calls `resetPasswordForEmail`. The link signs the user in, and the app shows only the new password screen until a password is saved, also after a restart. The **Reset Password** email template in the dashboard must contain `{{ .ConfirmationURL }}`, and the redirect URL below must be allowed. A link works only on the phone that asked for it.

When the server refuses a second request as too soon, it can already expect the secret of that refused request for the first link. So the app keeps both secrets and tries the second one if the first does not match (see [`src/lib/passwordReset.ts`](src/lib/passwordReset.ts)).

### Supabase Auth settings

These settings live only in the Supabase dashboard (**Authentication**). The app's own checks do not protect the API, so the hosted project must have these values. If you change one, update this table.

| Setting | Value | Why |
|---------|-------|-----|
| Minimum password length | 8 | Same as `MIN_PASSWORD_LENGTH` in `src/lib/passwordValidation.ts`. |
| Leaked password protection | On (Pro plan and above) | Rejects passwords that are known from data breaches. |
| Confirm email | On | A new account must prove that it owns the address. |
| Anonymous sign-ins | Off | The app does not use them. |
| Site URL | `com.celestialdragonfly.malle://auth/callback` | Where a link goes when the requested address is not allowed. |
| Redirect URLs | `com.celestialdragonfly.malle://auth/callback` only, no wildcard | The app always asks for this address, so development builds need no other entry. |
| Sign-up and email link requests | 30 per 5 minutes for each IP address | Supabase default. |
| Sign-in and token refresh requests | 150 per 5 minutes for each IP address | Supabase default. |
| Link and code verification requests | 30 per 5 minutes for each IP address | Supabase default. |
| Emails sent | Built-in service: a very low hourly limit for the whole project | It delivers only to members of the Supabase organization, so it is for development only. Set up custom SMTP, then set a limit that fits the expected sign-ups, before a public release. |
| CAPTCHA | Off | The app cannot show one yet. If you turn it on first, sign-up, sign-in, password change and account deletion stop. Add app support first. Review this before a public release. |

Older passwords of 6 or 7 characters still work: Supabase signs the user in and adds a weak-password notice, so the sign-in screen accepts 6 characters or more.

To check the values from outside the dashboard, set `URL` and `KEY` to your project URL and publishable key:

```bash
# Password length. A 1-character password can never create an account. Expect "at least 8 characters".
curl -s "$URL/auth/v1/signup" -H "apikey: $KEY" -H 'Content-Type: application/json' \
  -d '{"email":"probe@example.com","password":"a"}'

# Redirect list. The token is invalid on purpose. The printed address must be the Site URL,
# not the address that you asked for.
curl -s -o /dev/null -w '%{redirect_url}\n' -G "$URL/auth/v1/verify" -H "apikey: $KEY" \
  --data-urlencode "token=invalid" --data-urlencode "type=signup" \
  --data-urlencode "redirect_to=com.celestialdragonfly.malle://other/path"
```

## Error reporting

A release build sends crashes and app errors to [Sentry](https://sentry.io). [`src/lib/errorReporting.ts`](src/lib/errorReporting.ts) is the only file that knows the service. Call `reportError(where, error)` instead of `console.error`. `where` is sent as written, so it must be a fixed text.

Without a key, and in development and test builds, nothing is sent.

| Name | Where | Value |
|---|---|---|
| `EXPO_PUBLIC_SENTRY_DSN` | `.env` | The project's DSN. It is baked into the app, so it is not a secret. |
| `SENTRY_AUTH_TOKEN` | Environment of the release build | Secret. Uploads the source maps. Keep it in a secrets manager, never in a file in the repository. |
| `SENTRY_ORG`, `SENTRY_PROJECT` | Environment of the release build | The names of your Sentry organization and project. |

With the token set, `assembleRelease` uploads the JavaScript source maps, so that stack traces show the source file names. iOS releases do not upload them yet: the Xcode build phases are not set up.

In the Sentry project settings, turn on **Prevent Storing of IP Addresses**.

A report holds the place and type of the error, a short error code, the stack, the app version, the platform, the Android version and the phone model. The app removes everything else, including the error message (except for `TypeError` and `ReferenceError`). A native crash does not pass through this filter: it holds what the Sentry library collects without personal data and breadcrumbs, including a random installation ID.

The library has native code. After you pull this change, build the app again (`npx expo run:android`).

## Native folders

The committed `android/` and `ios/` folders are the source of truth for the native apps. Edit the native files by hand. **Do not run `npx expo prebuild`** (with or without `--clean`) in this repository: it writes the folders again from `app.json` and removes the hand-made changes, such as release signing, removed permissions, backup rules and the splash screen. If it ran by mistake, do not commit the result. Restore the two folders from git.

A change in `app.json` alone does not reach the native build. When you change one of these settings, change the native files in the same commit:

| `app.json` setting | Native files |
|---|---|
| `name` | `android/app/src/main/res/values/strings.xml`, `android/settings.gradle`, `CFBundleDisplayName` in `ios/MallE/Info.plist` and `ios/MallE/Info-Debug.plist` |
| `version` | `versionName` in `android/app/build.gradle`, `CFBundleShortVersionString` in both `Info.plist` files |
| `android.package`, `ios.bundleIdentifier` | `applicationId` and `namespace` in `android/app/build.gradle` (a new package also moves the Kotlin files), `PRODUCT_BUNDLE_IDENTIFIER` in `ios/MallE.xcodeproj/project.pbxproj` |
| `scheme` | `android/app/src/main/AndroidManifest.xml`, `CFBundleURLSchemes` in both `Info.plist` files. The sign-in redirect address in the app and in Supabase uses it too |
| `orientation` | `android:screenOrientation` in `android/app/src/main/AndroidManifest.xml`, `UISupportedInterfaceOrientations` in both `Info.plist` files |
| `userInterfaceStyle` | the parent of `AppTheme` in `android/app/src/main/res/values/styles.xml`, `UIUserInterfaceStyle` in both `Info.plist` files |
| `icon`, `android.adaptiveIcon` | the `mipmap` and `drawable` folders and `values/colors.xml` in `android/app/src/main/res/`, `ios/MallE/Images.xcassets/AppIcon.appiconset/` |
| `ios.supportsTablet` | `TARGETED_DEVICE_FAMILY` in the Xcode project |
| `android.allowBackup` | `android/app/src/main/AndroidManifest.xml` |
| `expo-build-properties` | `ios/Podfile.properties.json`, `IPHONEOS_DEPLOYMENT_TARGET` in the Xcode project |
| `expo-image-picker` texts | `NSPhotoLibraryUsageDescription` in both `Info.plist` files. The app does not open the camera, so there is no camera text |

`src/config/nativeRelease.test.ts` (part of `npm test`, which CI runs) fails if the name, version, app id, link scheme, orientation, interface style or photo text differ. It does not check the other rows.

## Project Structure
```markdown
mall-e-app/
   ├── android/             # Native Android project, edited by hand
   ├── ios/                 # Native iOS project, edited by hand
   ├── src/
   │   ├── components/      # Reusable UI components
   │   ├── config/          # App configuration (for example app links)
   │   ├── context/         # React Context (state management)
   │   ├── data/            # Local app data assets
   │   ├── hooks/           # Custom React hooks
   │   ├── lib/             # Helpers and the Supabase client
   │   ├── navigation/      # Navigation configuration
   │   ├── screens/         # App screens
   │   ├── testUtils/       # Shared test helpers
   │   ├── types/           # TypeScript type definitions
   │   └── utils/           # Small helper functions
   ├── supabase/            # Edge functions (the database files are in Project-Mall-E/scripts)
   ├── scripts/             # Project scripts (agent skills sync, pre-commit review)
   ├── .agents/             # Agent skills (React Native best practices)
   ├── .github/             # CI workflows
   ├── App.tsx              # Root component
   └── package.json
```

## Agent skills (AI-assisted development)

The repo includes React Native best-practice guidelines in `.agents/skills/react-native-skills/` so that AI coding agents (e.g. Cursor, OpenCode) follow shared rules when building or refactoring code. The content is synced from [vercel-labs/agent-skills](https://github.com/vercel-labs/agent-skills).

**To update the agent skills** when the upstream repo adds or changes rules, run from the project root:

```bash
npm run update:agent-skills
```

Or run the script directly:

```bash
./scripts/sync-react-native-skills.sh
```

You can pass a branch or tag to sync from a specific ref, e.g. `./scripts/sync-react-native-skills.sh main`. After syncing, review the changes and commit. See [.agents/README.md](.agents/README.md) for more detail.

## Setup Instructions

### Step 1: Clone the Repository

```bash
# Clone the repo
git clone https://github.com/Project-Mall-E/mall-e-app.git

# Navigate to project root
cd mall-e-app
```

The scraper and the database files are in a separate repository, [Project-Mall-E/scripts](https://github.com/Project-Mall-E/scripts). You do not need it to run the app against an existing Supabase project. You need it to generate the database types again after a database change: see [supabase/README.md](supabase/README.md).

### Step 2: Install App Dependencies

```bash
cd mall-e-app
npm ci
```

- Commit `package-lock.json` so everyone gets the same versions.
- See [Dependencies](#dependencies) for full instructions on installing, upgrading, adding, and troubleshooting dependencies.

### Git hooks (Lefthook)

Pre-commit hooks run checks before each commit so broken code is not committed. They use **TypeScript** (typecheck), **ESLint**, **cspell** (spelling), **CodeRabbit** (AI review) and the **tests**. All of these tools are installed as dev dependencies when you run `npm install`, except the CodeRabbit CLI. The hook skips that review if the CLI is not installed or not signed in. ESLint and cspell check only the staged files, and the ESLint fixes are added to the commit.

**Installation (all platforms):** No extra steps. When you run `npm install` in `mall-e-app` (Step 2 above), the `prepare` script automatically runs `lefthook install` and installs the Git hooks. This works the same on Linux, Mac, and Windows.

**Verify hooks are installed:** Run `npx lefthook install`. It should complete without errors.

**Verify the hook runs:** Run `npx lefthook run pre-commit` (or `npm run validate:hooks`). Success means the pre-commit checks (e.g. typecheck) run and pass.

If a commit is blocked by the hook, fix the reported errors and try again. To skip hooks for a single commit (not recommended): `git commit --no-verify`.

### Step 3: Run the App

This project uses **Expo Developer Builds** (custom dev client with `expo-dev-client`), not Expo Go. You run a native build that connects to the Metro bundler for fast refresh and dev tools.

#### Option A: Web Browser (easiest — no native setup)

```bash
npm run web
```

Opens the app in your default browser. Best for initial testing and development.

#### Option B: iOS (Mac only)

```bash
npx expo run:ios
```

Builds the native app and opens it in the iOS Simulator (requires Xcode). First run may take a few minutes while the native project is built.

#### Option C: Android

```bash
npx expo run:android
```

Builds the native app and opens it in the Android emulator (requires Android Studio and an AVD). First run may take a few minutes.

##### Android release APK (embedded JS, no Metro)

A release build is signed with a private key that is not in this repository. Set these four values in `~/.gradle/gradle.properties` or as environment variables. A release build stops if one is missing.

| Name | Value |
|---|---|
| `MALLE_RELEASE_STORE_FILE` | Absolute path of the keystore |
| `MALLE_RELEASE_STORE_PASSWORD` | Keystore password |
| `MALLE_RELEASE_KEY_ALIAS` | Key alias |
| `MALLE_RELEASE_KEY_PASSWORD` | Key password |

Create the key once. Keep it and its passwords in a secrets manager with a backup: if you lose it, you cannot update installed apps.

```bash
keytool -genkeypair -v -keystore /path/outside/the/repo/malle-release.jks \
  -alias malle -keyalg RSA -keysize 4096 -validity 10000
```

`EXPO_PUBLIC_*` values from `.env` are baked in at bundle time. From the app root (`mall-e-app`):

```bash
set -a
source .env
set +a
NODE_ENV=production ./android/gradlew -p android assembleRelease
adb install -r android/app/build/outputs/apk/release/app-release.apk
```

If `adb install` fails with `INSTALL_FAILED_UPDATE_INCOMPATIBLE`, the device has a copy signed with a different key, such as a debug build. Run `adb uninstall com.celestialdragonfly.malle`, then install again. Uninstalling erases the app's data on that device. The same applies when you go from a release build back to a debug build.


#### Option D: Physical device (iPhone or Android)

1. **Build and install the dev client** on your device:
   - **iOS**: Connect your iPhone, then run `npx expo run:ios` and choose your device from the list (or open `ios/MallE.xcworkspace` in Xcode and run to your device).
   - **Android**: Enable USB debugging, connect the device, then run `npx expo run:android` (it will install the debug build).
2. **Start the dev server:** `npm start`
3. The app on your device will connect to Metro. If it doesn’t, shake the device (or press the menu key on Android) to open the dev menu and enter your machine’s IP (your computer and phone must be on the same Wi‑Fi network).

**Note:** We no longer use Expo Go; the app requires a developer build that includes native code and the dev client.

---

## Dependencies

### 1. Installing dependencies

**First time (after clone) or when someone else has updated `package.json`:**

```bash
cd mall-e-app
npm ci
```

- `npm ci` installs exactly what `package-lock.json` lists. It fails if the lockfile does not match `package.json`.
- When you change a dependency, use `npm install` and commit `package.json` and `package-lock.json` together.
- CI runs `npm run audit:check`. It fails on a new high or critical advisory in the app dependencies. If you cannot fix one, add it to `audit-exceptions.json` with the reason and a date for the next review.
- If you see peer dependency or version errors, see [Troubleshooting dependencies](#4-troubleshooting-dependencies) below.

### 2. Upgrading dependencies

**Expo and React Native–related packages (recommended):**

```bash
cd mall-e-app
npx expo install --fix
```

This aligns Expo SDK packages and React/React Native to versions compatible with your current SDK. Run it after upgrading the Expo SDK or when you see version mismatch errors.

**Other packages:**

- Update version ranges in `package.json`, then run `npm install`.
- Or use `npm update` to bump within existing semver ranges (e.g. `^1.0.0`).

**Major upgrades (e.g. new Expo SDK):**

- Follow the [Expo upgrade guide](https://docs.expo.dev/workflow/upgrading-expo/) for your target SDK.
- Then run `npx expo install --fix` and fix any breaking changes.

### 3. Adding dependencies

**Expo / React Native / React ecosystem packages:**

Use Expo’s installer so versions stay compatible with the current SDK:

```bash
cd mall-e-app
npx expo install <package-name>
```

Examples: `npx expo install expo-camera`, `npx expo install @react-navigation/native`.

**Plain JavaScript/TypeScript packages (no Expo/RN coupling):**

```bash
npm install <package-name>
```

For dev-only tools (e.g. linters, types):

```bash
npm install --save-dev <package-name>
```

- Do **not** manually add or upgrade `react` or `react-native` unless you are following an Expo upgrade; use `npx expo install` for those.

### 4. Troubleshooting dependencies

**React version mismatch (“react” and “react-native-renderer” must match):**

- This happens when `react` and the React version used by React Native get out of sync.
- Fix: run `npx expo install --fix` to align versions.
- If the error persists, ensure `package.json` does not use a newer React than Expo supports. Keep `react` and `react-dom` at the exact version in [`package.json`](package.json), not a range.

**Peer dependency conflicts or “npm install” fails:**

```bash
cd mall-e-app
rm -rf node_modules
npm cache clean --force
npm ci
```

Do not delete `package-lock.json`. That replaces every tested version at once.

If conflicts remain, try:

```bash
npm install --legacy-peer-deps
```

**“Cannot read property 'default' of undefined” or odd runtime errors after install:**

- Often caused by mixed React versions or stale Metro cache.
- Fix: align versions with `npx expo install --fix`, then clear and restart:

```bash
rm -rf node_modules
npm install
npx expo start --clear
```

**Expo/React Native version incompatibility:**

- Check [Expo SDK versions](https://docs.expo.dev/versions/latest/) for the React and React Native versions that match your SDK.
- Prefer `npx expo install <pkg>` when adding or upgrading Expo/RN-related packages.

---

## Troubleshooting

### Product data not loading

**Symptom:** App loads but product feeds are empty

**Fix:**
- Confirm you are signed in (product reads require `authenticated` in Supabase RLS).
- Verify `.env` has valid `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
- Verify your Supabase `products` and `stores` tables contain rows.
- Restart Metro after any `.env` changes: `npm start -- --clear`.

### Feeds or search show an error (database function missing)

**Symptom:** A signed-in user sees an error on Home, Explore or Search.

The app calls these database functions:

- `shuffled_products_by_store` for the product feeds
- `search_catalog` for search results
- `search_catalog_facets` for filter choices

It also calls the `delete-account` [edge function](supabase/functions/README.md).

**Fix:** Make sure your Supabase project has the database that [Project-Mall-E/scripts](https://github.com/Project-Mall-E/scripts/tree/main/supabase) defines. Its README says how to build it.

### npm install fails

**Error: "Cannot find module" or dependency conflicts**

See [Troubleshooting dependencies](#4-troubleshooting-dependencies) for full steps (clean reinstall, cache clear, and when to use `--legacy-peer-deps`).

### Expo start fails

**Error: "Metro bundler failed"**

```bash
# Clear Expo cache
npm start -- --clear

# Or use:
npx expo start --clear
```

**Error: "Port 8081 already in use"**

```bash
# Use different port
npm start -- --port 8082

# Or find and kill the process using port 8081
# Windows: netstat -ano | findstr :8081
# Mac/Linux: lsof -ti:8081 | xargs kill
```

### Images not loading

- Check internet connection
- Verify image URLs in Supabase product rows are valid
- Some stores may block external image requests (normal)

### SDK version mismatch (developer build)

**Error: "Project is incompatible with this version of Expo Go" or similar**

This app does **not** use Expo Go; it uses Expo Developer Builds. If you see compatibility errors:

- **On device/simulator:** Rebuild the dev client so it matches the project’s Expo SDK: run `npx expo run:ios` or `npx expo run:android` again (clean if needed: e.g. `npx expo run:ios --no-build-cache`).
- **Quick workaround:** Run in the browser: `npm run web`.

---

## Development Workflow

### Making Changes

1. **Edit code** in `src/` folder
2. **Save** - Metro bundler will auto-reload
3. **Shake device** or press `m` in terminal to open Dev Menu

### Useful Commands

```bash
npm install        # Install dependencies (run after clone or when package.json changes)
npm start          # Start Metro dev server (for dev builds / web)
npm run web        # Run in web browser (no native build)
npm test           # Run the Jest tests
npm run typecheck  # Type-check with tsc
npm run lint       # Lint the whole repo with ESLint, as CI does
npm run update:agent-skills  # Sync the agent skills
npx expo run:ios     # Build and run on iOS simulator (Mac only, developer build)
npx expo run:android # Build and run on Android emulator (developer build)

# Clear cache if you see weird errors
npm start -- --clear
```

### Hot Reloading

- **Fast Refresh**: Automatically reloads when you save files
- If something breaks, press `r` in the terminal to reload manually

---

## Testing the App

### Automated tests

Tests use Jest (`jest-expo` preset) and React Native Testing Library. `AsyncStorage` and Supabase are mocked in `jest.setup.js`.

```bash
npm test                 # run all tests once
npm test -- --watch      # re-run on change
npm test -- UserContext  # run files that match a name
```

Test files sit next to the code as `*.test.ts(x)`. The same command runs in the pre-commit hook and in CI (`.github/workflows/test.yml`). Tests do not replace device screenshots for UX changes.

### Quick Feature Test Checklist:

- [ ] **Home Screen**: Shows products from subscribed stores (the setup after sign-up asks which stores)
- [ ] **Explore tab**: Scroll the full-screen feed; use the filter button to pick stores
- [ ] **Search tab**: Type to search; see store and product results; subscribe to stores from results
- [ ] **Tap product**: Opens Product Detail screen
- [ ] **Heart icon**: Adds/removes from favorites
- [ ] **Subscribe button**: Toggle store subscription
- [ ] **Profile tab, Favorites section**: View hearted products
- [ ] **Profile tab, Lists section**: Create a new list, add products to it
- [ ] **Product Detail**: "View on [Store]" opens store link
- [ ] **Auth**: Sign up (with email confirmation), sign in, Profile tab (edit profile, sign out)
---

## Known Issues

### Current Limitations:

1. **Developer builds required**: The app uses Expo Developer Builds (custom dev client), not Expo Go; you need Xcode (iOS) or Android Studio (Android) to run on device or simulator.
2. **Web for quickest start**: For the fastest run without native tooling, use `npm run web`; iOS/Android require native setup.
3. **Supabase required**: Product reads, auth, and profiles depend on a configured Supabase project and a local `.env` with `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Favorites, lists and followed stores are kept in the Supabase account (tables `product_favorites`, `lists`, `list_items` and `store_favorites`), with a copy on the phone (AsyncStorage).

### Planned Improvements:

- [ ] Backend API for real-time product updates
- [ ] Push notifications for price drops
- [ ] Share products with friends

---

## Tech Stack

- **React Native**: Mobile framework
- **Expo**: Development tooling
- **TypeScript**: Type safety
- **React Navigation**: Screen navigation (tabs: Home, Explore, Search, Profile)
- **ThemeContext**: Shared UI color tokens for screens and components
- **Supabase**: Authentication and user profiles (email/password, RLS)
- **AsyncStorage**: Local data persistence (session, and the phone's copy of favorites, lists and followed stores)

---

## Project Context

This project is a React Native frontend backed by Supabase:

1. **Frontend (React Native)**: Mobile app interface
   - Located in `mall-e-app/`
   - Handles browsing, search, favorites, lists, and profile UX

2. **Backend (Supabase)**: Data and auth platform
   - Provides product catalog data (including product image arrays)
   - Handles authentication, profiles, and RLS policies

---
