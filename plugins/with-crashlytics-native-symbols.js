// React Native Firebase's plugin only applies the Crashlytics Gradle plugin; without this, the release build has no
// uploadCrashlyticsSymbolFileRelease task and native crashes (Hermes, Twilio, other .so libraries) show unsymbolicated.
const { withAppBuildGradle } = require('expo/config-plugins');

const MARKER = 'nativeSymbolUploadEnabled';

// React Native Firebase appends `apply plugin` at the end of the file, after `android { buildTypes {} }`, where a
// `firebaseCrashlytics {}` block wouldn't exist yet. `withId` runs once the plugin is applied, whatever the order.
const CONFIG = `
plugins.withId('com.google.firebase.crashlytics') {
    android.buildTypes.release.firebaseCrashlytics.${MARKER} = true
}
`;

function withCrashlyticsNativeSymbols(config) {
  return withAppBuildGradle(config, (cfg) => {
    if (!cfg.modResults.contents.includes(MARKER)) {
      cfg.modResults.contents += CONFIG;
    }

    return cfg;
  });
}

module.exports = withCrashlyticsNativeSymbols;
