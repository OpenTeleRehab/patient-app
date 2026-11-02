const { AndroidConfig, withAndroidManifest, withDangerousMod } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

const ICON_NAME = 'ic_notification';
const DENSITIES = ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi'];

const withNotificationIconFiles = (config, { iconsDir }) =>
  withDangerousMod(config, [
    'android',
    (config) => {
      const resDir = path.join(config.modRequest.platformProjectRoot, 'app/src/main/res');

      DENSITIES.forEach((density) => {
        const source = path.join(config.modRequest.projectRoot, iconsDir, `drawable-${density}`, `${ICON_NAME}.png`);
        const targetDir = path.join(resDir, `drawable-${density}`);

        fs.mkdirSync(targetDir, { recursive: true });
        fs.copyFileSync(source, path.join(targetDir, `${ICON_NAME}.png`));
      });

      return config;
    },
  ]);

const withDefaultNotificationIcon = (config) =>
  withAndroidManifest(config, (config) => {
    const mainApplication = AndroidConfig.Manifest.getMainApplicationOrThrow(config.modResults);

    // expo-notifications has no per-notification icon and otherwise uses the launcher icon (a white blob on
    // Android); FCM needs it for the pushes it displays itself
    for (const name of [
      'com.google.firebase.messaging.default_notification_icon',
      'expo.modules.notifications.default_notification_icon',
    ]) {
      AndroidConfig.Manifest.addMetaDataItemToMainApplication(
        mainApplication,
        name,
        `@drawable/${ICON_NAME}`,
        'resource',
      );
    }

    return config;
  });

module.exports = (config, props = { iconsDir: 'assets/notification-icon' }) =>
  withDefaultNotificationIcon(withNotificationIconFiles(config, props));
