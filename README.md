# Overview

OpenTeleRehab patient app for the HIV / rehab platform: the mobile app for patients and health workers (PHC workers). It replaces the previous bare React Native app (archived at `../archived/patient-app`) and is built with [Expo](https://expo.dev) (SDK 58, React Native 0.88, TypeScript, Expo Router).

It updates the store app in place: the Android package `org.hi.patient` and the iOS bundle id `org.hi.telerehabilitation` stay as they were, and users' data from the previous app (registration, offline work) is migrated on first launch.

See [CLAUDE.md](CLAUDE.md) for the architecture, conventions and the rules that keep users' data across updates.

# Requirements

- [Git](https://git-scm.com/) version >= 2.0.0
- [NodeJS](https://nodejs.org/en/download/package-manager/) version 26.15.0 (`.nvmrc`, also pinned in `eas.json` and the Ansible `node_version`; at least 24.12.0, required by the Firebase JS SDK)
- [Yarn](https://classic.yarnpkg.com/en/docs/install) 1.x (the project uses `yarn.lock`)
- JDK ([OpenJDK](https://openjdk.org/install/)) version >= 17, for Android builds
- Android SDK, with the environment variables set

  ```bash
  vi ~/.zshrc.local
  ```

  Add the following lines

  ```bash
  export ANDROID_HOME=$HOME/Android/Sdk
  export PATH=$PATH:$ANDROID_HOME/emulator
  export PATH=$PATH:$ANDROID_HOME/platform-tools
  ```

  Reload the configuration (restart your terminal or run)

  ```bash
  source ~/.zshrc.local
  # source ~/.bash_profile
  ```

- iOS: a Mac with Xcode [TODO]

**Note:** Calls (Twilio, CallKeep), push notifications (Firebase), root detection and the other native modules need a [development build](https://docs.expo.dev/develop/development-builds/introduction/). Expo Go runs the rest of the app, without them.

# Development Setup

1. Clone the project to your development workspace and go to its root directory

   ```bash
   git clone git@git.web-essentials.asia:hiv-tra-20/patient-app.git ~/dev/docker-projects/hiv/patient-app
   ```

2. Install the node packages (this also applies the patches in `patches/`)

   ```bash
   nvm use
   yarn install
   ```

3. Configure the API URLs

   ```bash
   cp .env.example .env.local
   ```

   Edit `.env.local` and set the default backends (patient, therapist, admin, phone lookup, chat). After registration the app uses the per-country URLs returned by the phone lookup instead.

4. Add the Firebase config files (git-ignored, one per environment) at the project root:
   - `google-services.json` (Android, with a client for the stage's package: `org.hi.patient.local`, `.latest`, `.demo`, or `org.hi.patient` for live)
   - `GoogleService-Info.plist` (iOS, for `org.hi.telerehabilitation`, which every stage builds; `GOOGLE_SERVICE_INFO_PLIST` overrides it)

   EAS builds take them from the `GOOGLE_SERVICES_JSON` / `GOOGLE_SERVICE_INFO_PLIST` secret files instead. `app.config.ts` warns when a file is for another app id.

   On Android each stage is its own app (`APP_STAGE`: `org.hi.patient.<stage>` for `local`, `latest`, `demo`; live, or no stage, is the store app's `org.hi.patient`), so development and test builds install beside the store app. On iOS every stage is the store app, `org.hi.telerehabilitation`, so it can go to TestFlight; a test build replaces the store app on the device. After changing `APP_STAGE`, regenerate the native project (`npx expo prebuild --clean`).

5. Start the JS server

   ```bash
   yarn start
   ```

## Android

1. Start an emulator, or plug in a device with USB debugging on, and check it's authorized

   ```bash
   adb devices
   ```

2. Build and install a development build, then start it

   ```bash
   yarn android   # npx expo run:android
   ```

   `android/` is generated (Continuous Native Generation) and not committed: configure native behaviour in `app.json`, `app.config.ts` and `plugins/`, never by editing `android/`. After changing them, regenerate it:

   ```bash
   npx expo prebuild -p android
   ```

> Note: if your home folder is on ecryptfs, Gradle fails with "File name too long" while dexing libraries. Build with a Gradle init script that moves the `node_modules` libraries' build folders to `/tmp`, or work from an ext4 folder.

## iOS [TODO]

```bash
yarn ios   # npx expo run:ios
```

# Build released app

## Android (.apk)

```bash
npx expo prebuild -p android
cd android && ./gradlew :app:assembleRelease
```

The APK is in `android/app/build/outputs/apk/release/`. [TODO] The generated project signs release builds with the debug key: set up the release keystore (or EAS Build) before publishing to the Play Store.

## Android (.aab, Google Play)

`make build-android-<stage>` (e.g. `make build-android-live`) builds both the APK and the AAB in one Gradle run (`:app:assembleRelease :app:bundleRelease`), regenerating `android/` for the stage and signing with the upload keystore from the Ansible vault (`SIGN=0` for the debug key, not for live; `CRASHLYTICS=1` also uploads the native symbols). The Jenkins / Ansible build runs the same target with the keystore it decrypted (the `ORG_GRADLE_PROJECT_HIV_UPLOAD_*` properties in the environment, used instead of the vault) and the `.env` it renders (`STAGE_FILE`). The AAB is in `android/app/build/outputs/bundle/release/app-release.aab`.

## iOS (.ipa)

On a Mac with Xcode, after `bundle install` (see below):

```bash
make build-ios-<stage>                    # e.g. make build-ios-latest: ad hoc IPA (live: App Store)
make build-ios-latest OPEN=0              # don't open the archive in Xcode's Organizer afterwards
make build-ios-live METHOD=ad-hoc         # METHOD: ad-hoc, app-store, development, enterprise
```

`make build-ios-<stage>` regenerates `ios/` for the stage (`expo prebuild --platform ios --clean`) and runs `bundle exec fastlane ios archive`, which archives the `PatientApp` scheme (`ios/PatientApp.xcworkspace`; the app still shows as OpenTeleRehab) (Release) and exports the IPA into `build/ios/` (`OpenTeleRehab-<version>[-<stage>]-<method>.ipa`), keeping the `.xcarchive` beside it, which then opens in Xcode's Organizer (to upload or export it again; `OPEN=0` skips it, the lane's `open:true` does it) and the logs in `build/ios/logs/`. The lane refuses an `ios/` generated for another stage. Run the lane on its own (`APP_STAGE=latest bundle exec fastlane ios archive method:ad-hoc`) to archive the project already generated.

Signing is automatic for the team in `app.json` (`appleTeamId`): Xcode creates or updates the certificates and profiles (`-allowProvisioningUpdates`) with the Apple account signed in to Xcode (Settings → Accounts), or, on a machine without one, an App Store Connect API key (`ASC_KEY_PATH` to the `.p8`, `ASC_KEY_ID`, `ASC_ISSUER_ID`). An ad hoc IPA installs only on devices registered with the team when its profile was made; register new ones in the Apple Developer portal (or `eas device:create`) and build again.

## Distribute test builds (Firebase App Distribution)

fastlane (`fastlane/Fastfile`, at the project root since `android/` and `ios/` are generated) uploads the Android release APK made as above to Firebase App Distribution. iOS builds aren't distributed through Firebase: install an ad hoc IPA from `make build-ios-<stage>` on a registered device, or upload an App Store IPA to TestFlight.

1. Install Ruby (>= 2.7) and the gems once: `bundle install`.
2. Get a Google service account key with the **Firebase App Distribution Admin** role on the Firebase project, and keep it out of git (`/firebase-service-account.json` is ignored).
3. Upload:

   ```bash
   export FIREBASE_SERVICE_ACCOUNT=./firebase-service-account.json
   bundle exec fastlane android distribute groups:testers                 # android/app/build/outputs/apk/release/app-release.apk
   bundle exec fastlane android distribute apk:path/to/app.apk notes:"Fix chat upload"
   ```

   Or with `make` (`make help` lists the targets): `make test-upload-<stage>` (`make test-upload-latest`; `make help` lists the stages) builds the release APK for that stage (`expo prebuild --clean`, then Gradle) and uploads it with the notes "Test upload"; `make distribute-android-<stage>` only uploads. Without `-<stage>`, `STAGE` applies. Options: `GROUPS`, `TESTERS`, `NOTES`, `APK`, `FIREBASE_SERVICE_ACCOUNT` (default `./firebase-service-account.json`), e.g. `make test-upload-latest GROUPS=qa`. `STAGE` loads `.env.<STAGE>` (`.env.latest`; `.env.local` for `local`) and exports it, so the stage's server URLs win over `.env.local`; a stage without its file is refused. The APK is signed like the Jenkins build: the upload keystore and its passwords come from the Ansible vault (`ansible.cfg`'s vault password file), the keystore decrypted into a temporary folder for the Gradle run only; `SIGN=0` uses the debug key instead (refused for `live`).

The stage is `APP_STAGE`, from the shell or the project's `.env` (written by the Ansible deploy role; `--env local` also loads `.env.local`); unset means live. Each stage is its own Firebase app: the app id is read from the client for the stage's package in `google-services.json`. Make sure the APK was built for the same stage.

| Variable                                 | Use                                                                                    |
| ---------------------------------------- | -------------------------------------------------------------------------------------- |
| `FIREBASE_SERVICE_ACCOUNT`               | path to the service account key (or `GOOGLE_APPLICATION_CREDENTIALS`)                  |
| `FIREBASE_GROUPS` / `FIREBASE_TESTERS`   | comma-separated tester group aliases / emails (the `groups:` / `testers:` options win) |
| `RELEASE_NOTES` / `RELEASE_NOTES_FILE`   | release notes (default: version, stage, branch and last commit)                        |
| `FIREBASE_APK`                           | the APK to upload, instead of the `apk:` option                                        |
| `FIREBASE_APP_ID`                        | overrides the app id read from the Firebase config files                               |
| `IOS_EXPORT_METHOD`                      | iOS export method for `ios archive` (the `method:` option wins)                        |
| `ASC_KEY_PATH` / `_ID` / `ASC_ISSUER_ID` | App Store Connect API key for automatic signing without an Xcode account               |

## Versions

As in the old app, the version comes from the stage being built (`app.config.ts`):

- `APP_VERSION` (`major.minor.patch`): the Jenkins / Ansible build sets it from `major_release_version` / `minor_release_version` (`config/ansible/group_vars`, `live_hiv` apart) and the job's `patch_release_version`; otherwise `version` in `app.json` applies.
- `APP_STAGE` (`local`, `latest`, `demo`, `live`): the version name gets `-<stage>` (`2.0.3-latest`), shown on About, and the Android package `org.hi.patient.<stage>`; `live`, or no stage, is the store build, plain `2.0.3` with the store ids. The iOS bundle id is `org.hi.telerehabilitation` for every stage. Ansible sets it from `stage`, `.env.local` to `local`, the EAS `development` profile to `local` and `preview` to `demo`.
- `android.versionCode` and `ios.buildNumber` follow from the version, `targetSdk * 10000000 + major * 1000000 + minor * 10000 + patch` (target SDK from `expo-build-properties` in `app.json`), so `2.0.514` is `362000514`. They must increase with every release and stay above the previous app's store builds (see "App update check" in CLAUDE.md), so raise the patch (below 10000; the deploy id) or the minor for each release.

Before a release, test the upgrade path: install the current store build, create offline data and sign in, then install the new build over it (`adb install -r`; a `live` build, since other stages are separate apps), and check that you're still registered and the queued work syncs.

# Code checks

- Lint (ESLint with `eslint-config-expo` and Prettier)

  ```bash
  yarn lint
  yarn lint:fix
  ```

- Formatting (Prettier)

  ```bash
  yarn format
  yarn format:check
  ```

- Types

  ```bash
  yarn typecheck
  ```

- Expo's project checks

  ```bash
  npx expo-doctor
  ```

Add packages with `npx expo install <package>` (`-- --dev` for dev dependencies), so their versions match the Expo SDK.

# Useful commands

## Debugging

- Log every Redux action with the state before and after (like the old app's `isDebugMode`): add `EXPO_PUBLIC_REDUX_LOGGER=1` to `.env.local` (`all` also logs RTK Query's actions), restart Metro with `yarn start --clear`, and open React Native DevTools with `j`. Development builds only.

## Android

- Check connected authorized or unauthorized device(s)

  ```bash
  adb devices
  ```

- Install a release APK over the installed app (keeps its data)

  ```bash
  adb install -r android/app/build/outputs/apk/release/app-release.apk
  ```

- Show the app's logs (the local development build; another stage's package for its builds)

  ```bash
  adb logcat --pid=$(adb shell pidof -s org.hi.patient.local)
  ```

- Uninstall the app from the device (deletes its data)

  ```bash
  adb uninstall org.hi.patient.local
  ```
