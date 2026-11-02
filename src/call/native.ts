import { isRunningInExpoGo } from 'expo';

// Calls need a development build: CallKeep creates its native event emitter on import, and Twilio's views need
// their native component, neither of which Expo Go has. Load them through these; each is undefined in Expo Go,
// where the call buttons are hidden.
export const isCallingSupported = !isRunningInExpoGo();

type CallKeep = typeof import('react-native-callkeep').default;
type Twilio = typeof import('react-native-twilio-video-webrtc');

let callKeep: CallKeep | undefined;
let twilio: Twilio | undefined;

export function getCallKeep(): CallKeep | undefined {
  if (isCallingSupported && !callKeep) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded on first use, never in Expo Go
    callKeep = (require('react-native-callkeep') as { default: CallKeep }).default;
  }

  return callKeep;
}

export function getTwilio(): Twilio | undefined {
  if (isCallingSupported && !twilio) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded on first use, never in Expo Go
    twilio = require('react-native-twilio-video-webrtc') as Twilio;
  }

  return twilio;
}
