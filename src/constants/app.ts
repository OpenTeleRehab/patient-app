import { Platform } from 'react-native';

// Set per build stage (`.env`, rendered by config/ansible); a build without them opens the store app's listing.
// Read with a static `process.env.EXPO_PUBLIC_*` access each, which Expo inlines when bundling.
export const STORE_URL = Platform.select({
  ios: process.env.EXPO_PUBLIC_APP_STORE_URL || '',
  default: process.env.EXPO_PUBLIC_PLAY_STORE_URL || '',
});
