import { isRunningInExpoGo } from 'expo';
import { Platform } from 'react-native';

// Native modules that crash the app on start when imported at the top in Expo Go. Load them through these
// instead; each resolves `undefined` where the module isn't available (use a development build there).

// React Native Firebase creates its native event emitter as soon as it's imported, which throws in Expo Go
// (no native module on either platform)
export async function loadFirebaseMessaging() {
  if (isRunningInExpoGo()) {
    return undefined;
  }

  return import('@react-native-firebase/messaging');
}

// Expo Go for Android lacks expo-notifications' push modules ("Cannot find native module
// 'ExpoTopicSubscriptionModule'"); on iOS it's fine
export async function loadNotifications() {
  if (Platform.OS === 'android' && isRunningInExpoGo()) {
    return undefined;
  }

  return import('expo-notifications');
}
