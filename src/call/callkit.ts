import { Platform } from 'react-native';

import { getCallKeep } from '@/call/native';
import { newUuid } from '@/call/uuid';
import { prepareCallAudio, setCallAudioEnabled } from '@/modules/call-audio';

// iOS: every call is a CallKit call from acceptance to end, with Twilio's audio handed to CallKit (Twilio's
// documented setup), so sound and microphone keep working in the background or locked. Android uses its foreground service.

const isCallKitPlatform = Platform.OS === 'ios';

let currentUuid: string | undefined;
// CallKit activated the audio session; it can do so before the room is joined (answered on the lock screen)
let isAudioActive = false;
let hasListeners = false;
let onHangUp: (() => void) | undefined;
let onMute: ((muted: boolean) => void) | undefined;

// Also called when the JS starts (`registerVoipCallHandler`), before CallKeep replays the events buffered while it
// wasn't running: a call answered on the lock screen before then has already had its audio session activated
export function listenToCallKitEvents() {
  const CallKeep = getCallKeep();

  if (!CallKeep || hasListeners) {
    return;
  }

  hasListeners = true;

  CallKeep.addEventListener('didActivateAudioSession', () => {
    isAudioActive = true;
    if (currentUuid) {
      setCallAudioEnabled(true);
    }
  });

  CallKeep.addEventListener('didDeactivateAudioSession', () => {
    isAudioActive = false;
    if (currentUuid) {
      setCallAudioEnabled(false);
    }
  });

  // Ended from the lock screen or the status bar
  CallKeep.addEventListener('endCall', ({ callUUID }) => {
    if (callUUID === currentUuid) {
      currentUuid = undefined;
      onHangUp?.();
    }
  });

  CallKeep.addEventListener('didPerformSetMutedCallAction', ({ muted, callUUID }) => {
    if (callUUID === currentUuid) {
      onMute?.(muted);
    }
  });
}

export function setCallKitHandlers(handlers: { onHangUp?: () => void; onMute?: (muted: boolean) => void }) {
  if ('onHangUp' in handlers) {
    onHangUp = handlers.onHangUp;
  }

  if ('onMute' in handlers) {
    onMute = handlers.onMute;
  }
}

// A call accepted (ours by the other side, or theirs by us): open its CallKit call, unless it already has one
// (answered on the system call screen, `uuid`), and keep Twilio's audio off until CallKit activates the session
export function beginCallKitCall({ peerName, isVideo, uuid }: { peerName: string; isVideo: boolean; uuid?: string }) {
  const CallKeep = getCallKeep();

  if (!isCallKitPlatform || !CallKeep || currentUuid) {
    return;
  }

  listenToCallKitEvents();
  prepareCallAudio();

  if (uuid) {
    // Answered on the system call screen: CallKit may have activated the audio already
    currentUuid = uuid;
    if (isAudioActive) {
      setCallAudioEnabled(true);
    }

    return;
  }

  currentUuid = newUuid();
  isAudioActive = false;
  CallKeep.startCall(currentUuid, peerName, peerName, 'generic', isVideo);
  CallKeep.reportConnectedOutgoingCallWithUUID(currentUuid);
}

export function setCallKitMuted(muted: boolean) {
  if (currentUuid) {
    getCallKeep()?.setMutedCall(currentUuid, muted);
  }
}

// The call is over: close its CallKit call and give Twilio its audio back for the next call
export function endCallKitCall() {
  if (!currentUuid) {
    return;
  }

  const uuid = currentUuid;

  currentUuid = undefined;
  getCallKeep()?.endCall(uuid);
  setCallAudioEnabled(true);
}

// An answer on the system call screen that won't become a call (expired, or another call is going on)
export function dropCallKitCall(uuid: string) {
  if (isCallKitPlatform) {
    getCallKeep()?.endCall(uuid);
  }
}
