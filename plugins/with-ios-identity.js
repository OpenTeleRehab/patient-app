// Expo writes the display name, category, version and build into Info.plist, but Xcode's General tab (Identity) reads
// them from build settings, so it showed them empty or as the template's 1.0 (1). Mirror the Info.plist values there
// so both agree.
const { withXcodeProject } = require('expo/config-plugins');

function quote(value) {
  return `"${String(value).replace(/"/g, '\\"')}"`;
}

module.exports = function withIosIdentity(config) {
  return withXcodeProject(config, (config) => {
    const settings = {
      INFOPLIST_KEY_CFBundleDisplayName: config.ios?.infoPlist?.CFBundleDisplayName ?? config.name,
      INFOPLIST_KEY_LSApplicationCategoryType: config.ios?.infoPlist?.LSApplicationCategoryType,
      MARKETING_VERSION: config.ios?.version ?? config.version,
      CURRENT_PROJECT_VERSION: config.ios?.buildNumber,
    };
    const buildConfigurations = config.modResults.pbxXCBuildConfigurationSection();

    for (const buildConfiguration of Object.values(buildConfigurations)) {
      const buildSettings = buildConfiguration?.buildSettings;

      // Only the app target's configurations have a bundle id; the project-level ones don't.
      if (!buildSettings?.PRODUCT_BUNDLE_IDENTIFIER) continue;

      for (const [key, value] of Object.entries(settings)) {
        if (value) buildSettings[key] = quote(value);
      }
    }

    return config;
  });
};
