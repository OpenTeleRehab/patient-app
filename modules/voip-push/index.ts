import { requireOptionalNativeModule } from 'expo';
import type { EventSubscription } from 'expo-modules-core';

type VoipPushModule = {
  getToken(): string | null;
  addListener(event: 'onTokenChange', listener: (event: { token: string }) => void): EventSubscription;
};

// iOS only; null on Android (calls ring from FCM there) and in Expo Go
const VoipPush = requireOptionalNativeModule<VoipPushModule>('VoipPush');

// The device's PushKit token (hex), sent to the server with the FCM token, which then rings calls on this device
// with a VoIP push; undefined until iOS gives one
export function getVoipToken(): string | undefined {
  return VoipPush?.getToken() || undefined;
}

export function addVoipTokenListener(listener: (token: string | undefined) => void): () => void {
  if (!VoipPush) {
    return () => undefined;
  }

  const subscription = VoipPush.addListener('onTokenChange', ({ token }) => listener(token || undefined));

  return () => subscription.remove();
}
