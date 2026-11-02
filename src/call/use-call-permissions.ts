import { useEffect } from 'react';

import { isCallingSupported } from '@/call/native';
import { setupCallKeep } from '@/call/system-call';
import { requestMicrophonePermissionEarly } from '@/permissions';

let running: Promise<void> | undefined;

// From the first screen after sign-in (Home, Patients), once it's shown: asked as the session started, the prompts
// opened while Set up PIN or Login was still switching to the app. Asked early so a call can be answered without a
// prompt first, and the phone account lets calls ring with the app in the background. Not in Expo Go.
export function useCallPermissions() {
  useEffect(() => {
    if (isCallingSupported) {
      // One after the other: the phone account's dialog would open over the microphone prompt
      running ??= requestMicrophonePermissionEarly()
        .then(() => setupCallKeep())
        .finally(() => {
          running = undefined;
        });
    }
  }, []);
}
