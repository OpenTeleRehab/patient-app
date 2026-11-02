// CallKeep's connection service is made a `microphone` foreground service: @config-plugins/react-native-callkeep
// declares it as `phoneCall`, which Android 14 only allows with MANAGE_OWN_CALLS held as a phone app.
// iOS's `voip` background mode (also in app.json, as the old app had it) comes from the CallKeep plugin.
// Twilio's own plugin isn't used: it sets Java 1.8 in the app's build.gradle, which current React Native can't
// build with. Its ProGuard rules are in expo-build-properties (app.json).
const { mergeContents } = require('@expo/config-plugins/build/utils/generateCode');
const { AndroidConfig, withAndroidManifest, withAppDelegate } = require('expo/config-plugins');

const CONNECTION_SERVICE = 'io.wazo.callkeep.VoiceConnectionService';

const withCallPermissions = (config) =>
  AndroidConfig.Permissions.withPermissions(config, [
    'android.permission.BIND_TELECOM_CONNECTION_SERVICE',
    'android.permission.MANAGE_OWN_CALLS',
    'android.permission.READ_PHONE_NUMBERS',
    'android.permission.CALL_PHONE',
    'android.permission.RECORD_AUDIO',
    'android.permission.CAMERA',
    'android.permission.MODIFY_AUDIO_SETTINGS',
    'android.permission.WAKE_LOCK',
    'android.permission.USE_FULL_SCREEN_INTENT',
    'android.permission.FOREGROUND_SERVICE',
    'android.permission.FOREGROUND_SERVICE_MICROPHONE',
  ]);

// CallKeep's library manifest limits READ_PHONE_STATE to Android 10 (it uses READ_PHONE_NUMBERS from 11), but its
// config plugin adds it unlimited and Expo then drops the limit ("conflicting android:maxSdkVersion"). Restore it so
// newer Android isn't asked for phone state for nothing.
const PHONE_STATE = 'android.permission.READ_PHONE_STATE';
const withPhoneStateLimit = (config) =>
  withAndroidManifest(config, (config) => {
    const permissions = config.modResults.manifest['uses-permission'] ?? [];

    permissions
      .filter((item) => item.$['android:name'] === PHONE_STATE)
      .forEach((item) => {
        item.$['android:maxSdkVersion'] = '29';
      });

    return config;
  });

// Declares the service itself when the CallKeep plugin hasn't yet (it then leaves it alone), or corrects its type
const withConnectionService = (config) =>
  withAndroidManifest(config, (config) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(config.modResults);

    app.service = app.service ?? [];

    let service = app.service.find((item) => item.$['android:name'] === CONNECTION_SERVICE);

    if (!service) {
      service = {
        $: {
          'android:name': CONNECTION_SERVICE,
          'android:exported': 'true',
          'android:permission': 'android.permission.BIND_TELECOM_CONNECTION_SERVICE',
        },
        'intent-filter': [{ action: [{ $: { 'android:name': 'android.telecom.ConnectionService' } }] }],
      };

      app.service.push(service);
    }

    service.$['android:label'] = config.name;
    service.$['android:foregroundServiceType'] = 'microphone';

    return config;
  });

// iOS: CallKit's provider is set up natively on every launch, as the old app's AppDelegate did. Without it, a push
// that launches the app in the background (`showSystemCall`) has a provider only if `setupCallKeep()` saved its
// settings on an earlier launch, so a phone that hadn't reached Home since installing rang nothing. JS `setup()` is
// then ignored on iOS, so these are the iOS options: keep them in step with `setupCallKeep` (src/call/system-call.ts).
const withCallKeepNativeSetup = (config) =>
  withAppDelegate(config, (config) => {
    if (config.modResults.language !== 'swift') {
      throw new Error('with-calls: expected a Swift AppDelegate');
    }

    // A Swift import of the framework module: through the bridging header (`#import "RNCallKeep.h"` or
    // `<RNCallKeep/RNCallKeep.h>`) the precompiled header failed with "module 'RNCallKeep' ... is not defined in any
    // loaded module map file" under `useFrameworks`
    const imported = mergeContents({
      tag: 'with-calls-callkeep-import',
      src: config.modResults.contents,
      newSrc: 'import RNCallKeep',
      anchor: /^import React$/m,
      offset: 1,
      comment: '//',
    });

    if (!imported.didMerge && !imported.didClear && !config.modResults.contents.includes('import RNCallKeep')) {
      throw new Error('with-calls: could not import RNCallKeep in the AppDelegate');
    }

    config.modResults.contents = imported.contents;

    const result = mergeContents({
      tag: 'with-calls-callkeep-setup',
      src: config.modResults.contents,
      newSrc: [
        '    RNCallKeep.setup([',
        `      "appName": "${config.name}",`,
        '      "supportsVideo": true,',
        '      "maximumCallGroups": "1",',
        '      "maximumCallsPerCallGroup": "1",',
        // Who a patient called stays out of the phone's call history (their health is private)
        '      "includesCallsInRecents": false,',
        '    ])',
      ].join('\n'),
      anchor: /return super\.application\(application, didFinishLaunchingWithOptions: launchOptions\)/,
      offset: 0,
      comment: '//',
    });

    if (!result.didMerge && !result.didClear && !config.modResults.contents.includes('RNCallKeep.setup(')) {
      throw new Error('with-calls: could not add RNCallKeep.setup to the AppDelegate');
    }

    config.modResults.contents = result.contents;

    return config;
  });

module.exports = (config) =>
  withCallKeepNativeSetup(withPhoneStateLimit(withConnectionService(withCallPermissions(config))));
