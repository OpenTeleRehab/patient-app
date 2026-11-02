import { DeviceEventEmitter, Platform } from 'react-native';

import { listenToCallKitEvents } from '@/call/callkit';
import { getCallKeep } from '@/call/native';
import {
  adoptSystemCall,
  dropSystemCall,
  holdSystemCallEvents,
  listenToSystemCalls,
  setTokenAnswerHandler,
} from '@/call/system-call';
import { store } from '@/store';
import { handleCallStart, joinWithPushToken } from '@/store/call-thunks';
import { parseVoipCall } from '@/utils/voip-call';

// iOS: a VoIP push the native side has already shown on the CallKit screen (`modules/voip-push`). It's taken over
// when it should ring here; otherwise (busy, the same caller starting again, already rung from the chat or an FCM
// push, not a call start) it's ended. The same decision as an FCM call push (`registerBackgroundMessageHandler`).
async function adoptVoipCall(uuid: string, payload: unknown) {
  const call = parseVoipCall(payload);

  if (!call) {
    dropSystemCall(uuid);
    return;
  }

  holdSystemCallEvents(uuid);

  let decision: string;

  try {
    decision = await store.dispatch(handleCallStart({ _id: call.messageId, rid: call.rid })).unwrap();
  } catch {
    // It's on screen already: better to let it ring than end a call that may be meant for us
    decision = 'ring';
  }

  if (decision === 'ring') {
    adoptSystemCall(uuid, call);
  } else {
    dropSystemCall(uuid);
  }
}

// Registered from the entry file, so it runs as soon as the JS does, also when iOS launched the app in the background
// for a VoIP push. Events CallKeep sent before any JavaScript listened (the push's call, and an answer or decline
// made before the JS started) come in one `didLoadWithEvents`; they're replayed to the listeners added here first.
export function registerVoipCallHandler() {
  const CallKeep = getCallKeep();

  if (Platform.OS !== 'ios' || !CallKeep) {
    return;
  }

  listenToSystemCalls();
  listenToCallKitEvents();
  // A call answered on the lock screen without a session joins with its push's room token instead of waiting for the PIN
  setTokenAnswerHandler((call) => store.dispatch(joinWithPushToken(call)).unwrap());

  CallKeep.addEventListener('didDisplayIncomingCall', ({ callUUID, fromPushKit, payload, error }) => {
    // Calls shown from JavaScript (`showSystemCall`) are tracked already. An error means CallKit didn't show it
    // (Do Not Disturb, blocked): nothing rings, and the caller's ringing time marks it missed.
    if (fromPushKit === '1' && !error) {
      adoptVoipCall(callUUID, payload).catch(() => undefined);
    }
  });

  CallKeep.addEventListener('didLoadWithEvents', (events) => {
    CallKeep.clearInitialEvents();
    events.forEach(({ name, data }) => DeviceEventEmitter.emit(name, data));
  });
}
