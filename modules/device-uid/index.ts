import { requireOptionalNativeModule } from 'expo';

type DeviceUidModule = {
  getDeviceUid(): string;
};

// iOS only; null on Android and in Expo Go (no native module there)
const DeviceUid = requireOptionalNativeModule<DeviceUidModule>('DeviceUid');

// react-native-device-info's `getUniqueId()` id, kept in the Keychain across reinstalls, so the push token's
// `device_id` stays the same after the update
export function getLegacyDeviceUid(): string | undefined {
  return DeviceUid?.getDeviceUid();
}
