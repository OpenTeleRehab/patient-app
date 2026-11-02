import { requireOptionalNativeModule } from 'expo';
import type { EventSubscription } from 'expo-modules-core';

type CallServiceModule = {
  start(title: string, text: string, withCamera: boolean): void;
  stop(): void;
  addListener(event: 'onAppClosed', listener: () => void): EventSubscription;
};

// Android only; null on iOS (CallKit keeps a call alive there) and in Expo Go
const CallService = requireOptionalNativeModule<CallServiceModule>('CallService');

// Start once the call has connected, while the app is still in the foreground (see CallServiceModule.kt)
export function startCallService(title: string, text: string, withCamera: boolean) {
  CallService?.start(title, text, withCamera);
}

export function stopCallService() {
  CallService?.stop();
}

// The app was swiped away from the recent apps during a call: the service keeps the process going for a few seconds
// so the call can be ended, then stops itself
export function addAppClosedListener(listener: () => void): EventSubscription | undefined {
  return CallService?.addListener('onAppClosed', listener);
}
