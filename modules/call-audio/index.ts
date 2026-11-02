import { requireOptionalNativeModule } from 'expo';

type CallAudioModule = {
  prepare(): void;
  setEnabled(enabled: boolean): void;
};

// iOS only; null on Android (no CallKit) and in Expo Go
const CallAudio = requireOptionalNativeModule<CallAudioModule>('CallAudio');

// Call before joining a Twilio room for a CallKit call: its audio then waits for CallKit (`setCallAudioEnabled`)
export function prepareCallAudio() {
  CallAudio?.prepare();
}

export function setCallAudioEnabled(enabled: boolean) {
  CallAudio?.setEnabled(enabled);
}
