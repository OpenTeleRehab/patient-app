/// <reference types="node" />

import type { ConfigContext, ExpoConfig } from 'expo/config';
import { AndroidConfig, withSettingsGradle, withStringsXml } from 'expo/config-plugins';
import { existsSync, readFileSync } from 'node:fs';

// Stages as in the old app's builds: the version name says which one a build is for (`2.0.3-latest`, `-demo`,
// `-local`), except live, the store build. Unset means live, so a build without the variable is the store app.
const APP_STAGES = ['local', 'latest', 'demo', 'live'];
const APP_STAGE = process.env.APP_STAGE || 'live';

// Extends app.json with the Firebase config files, which are per environment and not committed.
// EAS builds get them from file environment variables (GOOGLE_SERVICES_JSON, GOOGLE_SERVICE_INFO_PLIST, uploaded
// as secret files on expo.dev); local builds use the git-ignored copies at the project root. Every stage is the same
// iOS app (see stageAppId), so one plist serves them all.
const GOOGLE_SERVICES_JSON = process.env.GOOGLE_SERVICES_JSON ?? './google-services.json';
const GOOGLE_SERVICE_INFO_PLIST = process.env.GOOGLE_SERVICE_INFO_PLIST ?? './GoogleService-Info.plist';
// `major.minor.patch`; the deploy role sets it from its release version vars, else app.json's `version` applies
const APP_VERSION = process.env.APP_VERSION;

// Expo names the generated iOS project after `name` (ios/PatientApp.xcworkspace, scheme and target PatientApp), so
// `name` is this; what users see under the icon is app.json's name, set as the display name below.
const IOS_PROJECT_NAME = 'PatientApp';

type Plugin = NonNullable<ExpoConfig['plugins']>[number];

function androidTargetSdk(plugins: Plugin[] = []): number {
  const buildProperties = plugins.find((plugin) => Array.isArray(plugin) && plugin[0] === 'expo-build-properties');
  const targetSdk = Array.isArray(buildProperties) ? buildProperties[1]?.android?.targetSdkVersion : undefined;

  if (typeof targetSdk !== 'number') {
    throw new Error('expo-build-properties android.targetSdkVersion must be set in app.json: the versionCode uses it');
  }

  return targetSdk;
}

// targetSdk * 10000000 + major * 1000000 + minor * 10000 + patch. The patch is the Jenkins deploy id (hundreds by
// now), which the old app's `major * 10000 + minor * 100 + patch` let carry into the minor, so a later minor could get
// a lower code. 2.x codes (362000000 up) stay above the old store builds (360011200 + patch) and this app's earlier
// builds (360020000 + patch). iOS gets the same number as its build number.
function appVersion(version: string, targetSdk: number) {
  if (!APP_STAGES.includes(APP_STAGE)) {
    throw new Error(`APP_STAGE must be one of ${APP_STAGES.join(', ')}, not "${APP_STAGE}"`);
  }

  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);

  if (!match) {
    throw new Error(`The app version must be major.minor.patch, not "${version}"`);
  }

  const [major, minor, patch] = match.slice(1).map(Number);

  // A larger minor or patch would carry into the next digit and could repeat or go below an earlier code
  if (major > 9 || minor > 99 || patch > 9999) {
    throw new Error(`The app version ${version} doesn't fit the versionCode (major < 10, minor < 100, patch < 10000)`);
  }

  return {
    // Android's versionName and the About page; App Store versions must be numbers only, so iOS gets `ios.version`
    name: APP_STAGE === 'live' ? version : `${version}-${APP_STAGE}`,
    number: version,
    code: targetSdk * 10000000 + major * 1000000 + minor * 10000 + patch,
  };
}

// Each Android stage gets its own package (`org.hi.patient.latest`, ...), so test builds install beside the store app
// instead of replacing it. Live keeps app.json's ids: it's the store app, which must update in place. iOS keeps the
// store bundle id for every stage: test builds go out through TestFlight, which only takes the store app's id (another
// id needs an App Store Connect app of its own, under a name other than the store app's).
function stageAppId(storeId?: string) {
  return storeId && APP_STAGE !== 'live' ? `${storeId}.${APP_STAGE}` : storeId;
}

// A file for another app id registers push tokens with the wrong app (or none): warn at build time
function checkFirebaseFiles(androidPackage?: string, iosBundleId?: string) {
  if (androidPackage && existsSync(GOOGLE_SERVICES_JSON)) {
    const json = JSON.parse(readFileSync(GOOGLE_SERVICES_JSON, 'utf8')) as {
      client?: { client_info?: { android_client_info?: { package_name?: string } } }[];
    };
    const packages = (json.client ?? []).map((client) => client.client_info?.android_client_info?.package_name);

    if (!packages.includes(androidPackage)) {
      console.warn(`⚠️  ${GOOGLE_SERVICES_JSON} has no client for ${androidPackage} (found: ${packages.join(', ')})`);
    }
  }

  if (iosBundleId && existsSync(GOOGLE_SERVICE_INFO_PLIST)) {
    const plist = readFileSync(GOOGLE_SERVICE_INFO_PLIST, 'utf8');
    const bundleId = /<key>BUNDLE_ID<\/key>\s*<string>([^<]*)<\/string>/.exec(plist)?.[1];

    if (bundleId !== iosBundleId) {
      console.warn(`⚠️  ${GOOGLE_SERVICE_INFO_PLIST} is for bundle id ${bundleId}, not ${iosBundleId}`);
    }
  }
}

// `name` is the iOS project's, but Android's label (app_name) and Gradle project name come from it too: keep both as
// the app's name there.
function withAndroidAppName(config: ExpoConfig, appName: string): ExpoConfig {
  const withLabel = withStringsXml(config, (stringsConfig) => {
    stringsConfig.modResults = AndroidConfig.Strings.setStringItem(
      [AndroidConfig.Resources.buildResourceItem({ name: 'app_name', value: appName })],
      stringsConfig.modResults,
    );

    return stringsConfig;
  });

  return withSettingsGradle(withLabel, (gradleConfig) => {
    gradleConfig.modResults.contents = gradleConfig.modResults.contents.replace(
      /rootProject\.name\s?=\s?(["']).*?\1/,
      `rootProject.name = '${appName.replace(/'/g, "\\'")}'`,
    );

    return gradleConfig;
  });
}

export default ({ config }: ConfigContext): ExpoConfig => {
  const appName = config.name ?? 'OpenTeleRehab';
  const version = appVersion(APP_VERSION || config.version || '', androidTargetSdk(config.plugins));

  const packageName = stageAppId(config.android?.package);
  const bundleIdentifier = config.ios?.bundleIdentifier;

  checkFirebaseFiles(packageName, bundleIdentifier);

  return withAndroidAppName(
    {
      ...config,
      name: IOS_PROJECT_NAME,
      slug: config.slug ?? 'patient-app',
      version: version.name,
      android: {
        ...config.android,
        googleServicesFile: GOOGLE_SERVICES_JSON,
        package: packageName,
        versionCode: version.code,
      },
      ios: {
        ...config.ios,
        buildNumber: String(version.code),
        bundleIdentifier,
        googleServicesFile: GOOGLE_SERVICE_INFO_PLIST,
        // Set here, Expo's name plugins leave them alone instead of writing `name`
        infoPlist: { ...config.ios?.infoPlist, CFBundleDisplayName: appName, CFBundleName: appName },
        version: version.number,
      },
    },
    appName,
  );
};
