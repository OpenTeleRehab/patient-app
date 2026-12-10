import { Platform } from 'react-native';

import { getCallKeep } from '@/call/native';
import { rungCallIds } from '@/call/rung-calls';
import { newUuid } from '@/call/uuid';
import { type ChatAuth, chatLogin, getMessage, selectChatUrls, updateMessageText } from '@/chat/rocketchat-api';
import { reportError } from '@/errors/report-error';
import i18n from '@/i18n';
import { showJoinCallNotification } from '@/notifications/join-call';
import { showMissedCallNotification } from '@/notifications/missed-call';
import { store } from '@/store';
import { chatApi } from '@/store/api/chat-api';
import { callActionPending, selectPendingCallAction } from '@/store/call-slice';
import { selectChatAuth } from '@/store/chat-connection-slice';
import { waitForRehydration } from '@/store/rehydration';
import { selectHasAccessToken } from '@/store/session-slice';
import { selectProfile } from '@/store/user-slice';
import { CALL_STATUS, isCallStart, isMissedCall, missedCallStatus } from '@/types/chat';
import { pushSenderName } from '@/utils/push-sender';

// How long an incoming call rings before it's given up, as the caller's side does
export const RING_TIMEOUT = 60_000;

// CallKeep's end reason for a call nobody answered
const END_REASON_UNANSWERED = 3;

export type SystemCall = {
  messageId: string;
  rid: string;
  isVideo: boolean;
  peerName: string;
  // iOS VoIP push: a token for the call's room only (`parseVoipCall`); kept here, never in the store
  callToken?: string;
};

// Joins a call answered on the lock screen without a session, with its push's room token (`joinWithPushToken`,
// registered by `registerVoipCallHandler`: the call thunks import this file). Resolves false when it can't.
type TokenAnswer = (call: SystemCall & { callToken: string; callKitUuid: string }) => Promise<boolean>;
let answerWithToken: TokenAnswer | undefined;

export const setTokenAnswerHandler = (handler: TokenAnswer | undefined) => {
  answerWithToken = handler;
};

// Calls shown on the system call screen, by CallKeep uuid; each resolves its `showSystemCall` promise when done
const calls = new Map<
  string,
  SystemCall & {
    settle: () => void;
    timer: ReturnType<typeof setTimeout>;
    statusCheck: ReturnType<typeof setInterval>;
    shownAt: number;
  }
>();

// While a call rings on the system call screen, its message is checked this often (`checkCallStatus`)
const STATUS_CHECK_INTERVAL = 3_000;
const checking = new Set<string>();

// The chat login for REST calls made without the socket, kept for this JS run: each login adds a login token for the
// user on the chat server
let restLogin: { identity: string; auth: ChatAuth } | undefined;

// Android's Telecom refuses a new incoming call straight away while another one rings, on any app (in logcat:
// rejected 144 ms after it was shown). CallKeep reports that as `endCall`, like a decline, and it was marked missed.
// Nobody declines that fast, so an end this soon is the system refusing it: busy for the caller. Not on iOS, where a
// decline made before JavaScript started (VoIP push) arrives right after the call is taken over.
const SYSTEM_REFUSAL_WINDOW = 1_000;

// iOS VoIP calls shown natively and not yet taken over (`adoptVoipCall`), with the answer or decline made meanwhile:
// CallKeep sends the events buffered before JavaScript started one after the other
const adopting = new Map<string, ('answer' | 'end')[]>();

const callInfo = ({ messageId, rid, isVideo, peerName }: SystemCall): SystemCall => ({
  messageId,
  rid,
  isVideo,
  peerName,
});
let hasListeners = false;
let isSetUp = false;

function finish(uuid: string) {
  const call = calls.get(uuid);

  if (call) {
    clearTimeout(call.timer);
    clearInterval(call.statusCheck);
    calls.delete(uuid);
    call.settle();
  }
}

// Marks a call declined on the system screen as missed straight over the chat's REST API, so the caller knows
// without the app being opened. If that can't be done (offline, chat down), `CallManager` sends it on the next
// chat login.
async function declineInBackground(call: SystemCall) {
  if (await setCallStatusOverRest(call.rid, call.messageId, missedCallStatus(call.isVideo))) {
    await pushStatusToOwnDevices(call.messageId, call.rid, missedCallStatus(call.isVideo));
  } else {
    store.dispatch(callActionPending({ action: 'decline', ...callInfo(call), at: Date.now() }));
  }
}

// Answered or declined here: the call also rings on our other devices (a health worker can be signed in on several),
// and one in the background has no chat connection, so only a push takes it off its system call screen. It goes to
// our own identity from our own name, which tells those devices a "missed" was a decline (`byOwnAccount`). Needs a
// real session: an app the push started from closed has none, and the other devices ring until their ringing time
// ends.
export async function pushStatusToOwnDevices(messageId: string, rid: string, status: string) {
  await waitForRehydration();
  const state = store.getState();
  const profile = selectProfile(state);

  if (!profile?.identity.startsWith('P') || !selectHasAccessToken(state)) {
    return;
  }

  await store.dispatch(
    chatApi.endpoints.sendChatPushNotification.initiate({
      _id: messageId,
      rid,
      identity: profile.identity,
      title: pushSenderName(profile),
      body: status,
    }),
  );
}

// For when there's no logged-in chat socket (background, headless, reconnecting): reuses the socket's login, else
// logs in with the saved profile. False when it couldn't be sent.
export async function setCallStatusOverRest(rid: string, messageId: string, status: string) {
  const rest = await restChatAuth();

  return !!rest && (await updateMessageText(rest.apiUrl, rest.auth, rid, messageId, status)).ok;
}

// The socket's login, else one made with the saved profile
async function restChatAuth() {
  await waitForRehydration();
  const state = store.getState();
  const profile = selectProfile(state);
  const { apiUrl } = selectChatUrls(state);
  const socketAuth = selectChatAuth(state);

  if (socketAuth) {
    return { apiUrl, auth: socketAuth };
  }

  if (!profile?.identity || !profile.chat_password) {
    return null;
  }

  if (restLogin?.identity !== profile.identity) {
    const login = await chatLogin(apiUrl, profile.identity, profile.chat_password);

    if (!login.ok) {
      return null;
    }

    restLogin = {
      identity: profile.identity,
      auth: { userId: login.data.data.userId, token: login.data.data.authToken },
    };
  }

  return { apiUrl, auth: restLogin.auth };
}

// Answered or declined on another of our devices (or given up by the caller) while it rings here. The push saying so
// needs a signed-in session on the device that answered, which an app the push started from closed doesn't have,
// and on iOS a silent push may not be delivered at all; the call's message says it in any case.
async function checkCallStatus(uuid: string) {
  const call = calls.get(uuid);

  if (!call || checking.has(uuid)) {
    return;
  }

  checking.add(uuid);
  try {
    const rest = await restChatAuth();

    if (!rest) {
      return;
    }

    const result = await getMessage(rest.apiUrl, rest.auth, call.messageId);

    if (!result.ok) {
      // The saved login expired: a new one next time
      if (result.status === 401 && restLogin?.auth === rest.auth) {
        restLogin = undefined;
      }

      return;
    }

    const text = result.data?.msg ?? '';

    if (!result.data || isCallStart(text)) {
      return;
    }

    // Missed by our own account is a decline on another of our devices, not a missed call
    const isOwnEdit = result.data.editedBy?._id === rest.auth.userId;

    endSystemCall(call.messageId, { missed: isMissedCall(text) && !isOwnEdit });
  } finally {
    checking.delete(uuid);
  }
}

function onAnswer(callUUID: string) {
  if (adopting.has(callUUID)) {
    adopting.get(callUUID)?.push('answer');
    return;
  }

  const CallKeep = getCallKeep();
  const call = calls.get(callUUID);

  if (!CallKeep || !call) {
    return;
  }

  const isSignedOut = !selectHasAccessToken(store.getState());

  if (Platform.OS === 'android') {
    // Android: the app takes over from the system screen
    store.dispatch(
      callActionPending({ action: 'answer', ...callInfo(call), at: Date.now(), isAcceptSent: isSignedOut }),
    );

    CallKeep.backToForeground();
    CallKeep.reportEndCallWithUUID(callUUID, END_REASON_UNANSWERED);
  } else if (isSignedOut && call.callToken && answerWithToken) {
    // iOS, signed out (the app was closed): joined at once with the push's room token, audio only, with the phone
    // still locked; no PIN and no session. If it can't be (no microphone permission), it waits for the PIN.
    const { callToken } = call;

    answerWithToken({ ...callInfo(call), callToken, callKitUuid: callUUID })
      .catch(() => false)
      .then((joined) => joined || waitForPin(callUUID, call));
  } else {
    waitForPin(callUUID, call);
  }

  // Signed out (the app was closed, or the phone locked on Login): the caller is told it was answered at once, over
  // the chat's REST API with the saved chat login, rather than ringing on until the PIN has been entered
  if (isSignedOut) {
    setCallStatusOverRest(call.rid, call.messageId, CALL_STATUS.ACCEPTED).catch(() => undefined);
  }

  finish(callUUID);
}

// iOS: the CallKit call stays for the whole call (`beginCallKitCall`), which is what keeps its audio going. Signed in,
// it's joined from the background with the phone still locked; signed out (as after a push that started the app),
// it waits for the PIN, which only the app can take.
function waitForPin(callUUID: string, call: SystemCall) {
  const isSignedOut = !selectHasAccessToken(store.getState());

  store.dispatch(
    callActionPending({
      action: 'answer',
      ...callInfo(call),
      at: Date.now(),
      callKitUuid: callUUID,
      isAcceptSent: isSignedOut,
    }),
  );

  if (isSignedOut) {
    showJoinCallNotification(call).catch(() => undefined);
  }
}

// Declined (an answered call was already removed from `calls`)
function onEnd(callUUID: string) {
  if (adopting.has(callUUID)) {
    adopting.get(callUUID)?.push('end');
    return;
  }

  const call = calls.get(callUUID);

  if (call) {
    finish(callUUID);
    if (Platform.OS === 'android' && Date.now() - call.shownAt < SYSTEM_REFUSAL_WINDOW) {
      setCallStatusOverRest(call.rid, call.messageId, CALL_STATUS.BUSY).catch(() => undefined);
    } else {
      declineInBackground(callInfo(call)).catch(() => undefined);
    }

    return;
  }

  // iOS: answered, then hung up on the lock screen before the app could join: it's missed for the caller
  const pending = selectPendingCallAction(store.getState());

  if (pending?.action === 'answer' && pending.callKitUuid === callUUID) {
    store.dispatch(callActionPending({ ...pending, action: 'decline', callKitUuid: undefined }));
  }
}

// Also called when the JS starts on iOS (`registerVoipCallHandler`), before CallKeep replays the events buffered
// while it wasn't running
export function listenToSystemCalls() {
  const CallKeep = getCallKeep();

  if (!CallKeep || hasListeners) {
    return;
  }

  hasListeners = true;
  CallKeep.addEventListener('answerCall', ({ callUUID }) => onAnswer(callUUID));
  CallKeep.addEventListener('endCall', ({ callUUID }) => onEnd(callUUID));
  // The system refused to show it (iOS: `CXErrorCodeIncomingCallError…`): nothing rings, so it isn't kept as ringing,
  // which would answer other callers busy, and the reason is reported, as the device log hides it
  CallKeep.addEventListener('didDisplayIncomingCall', ({ callUUID, error, errorCode }) => {
    if (errorCode) {
      reportError(new Error(`System call screen refused the call: ${errorCode}`), { error, source: 'showSystemCall' });
      finish(callUUID);
    }
  });
}

// Registers the app with the system call service (Android: its phone account, which asks for permission once).
// Call after sign-in, with the app in the foreground.
export async function setupCallKeep() {
  const CallKeep = getCallKeep();

  if (!CallKeep || isSetUp) {
    return;
  }

  try {
    await CallKeep.setup({
      // Ignored: iOS is set up natively at launch with these options (plugins/with-calls.js); keep them in step
      ios: {
        appName: 'OpenTeleRehab',
        supportsVideo: true,
        maximumCallGroups: '1',
        maximumCallsPerCallGroup: '1',
        // Who a patient called stays out of the phone's call history (their health is private)
        includesCallsInRecents: false,
      },
      android: {
        alertTitle: i18n.t('call.permission.title'),
        alertDescription: i18n.t('call.permission.message'),
        cancelButton: i18n.t('common.cancel'),
        okButton: i18n.t('common.ok'),
        additionalPermissions: [],
      },
    });

    CallKeep.setAvailable(true);
    isSetUp = true;
    listenToSystemCalls();
  } catch {
    // Without a phone account the call still rings in the app while it's open
  }
}

// Android: a system call left from an earlier JS run (a reload, or JS restarted while it rang) can't be answered or
// ended any more, since its record and ringing timer went with that run, and it would ring until the phone restarts.
// Run once when the JS starts, before any push shows a new one. Not on iOS, where an answer on the CallKit screen
// launches the app and that CallKit call carries the whole call (`beginCallKitCall`).
export function endLeftoverSystemCalls() {
  if (Platform.OS === 'android') {
    getCallKeep()?.endAllCalls();
  }
}

// Whether calls can ring on the system call screen (not in Expo Go)
export const canShowSystemCall = () => !!getCallKeep();

export const isRingingOnSystemScreen = (messageId: string) =>
  [...calls.values()].some((item) => item.messageId === messageId);

// The rooms whose calls ring on the system call screen: another caller is busy meanwhile (`decideCallStart`)
export const systemCallRooms = () => [...calls.values()].map((item) => item.rid);

// The caller started again while their call rings on the system call screen: the old one goes without being
// missed, so the new one can ring (Android refuses a second one while the first rings)
export function endSystemCallsInRoom(rid: string) {
  const CallKeep = getCallKeep();

  calls.forEach((call, uuid) => {
    if (call.rid === rid) {
      CallKeep?.reportEndCallWithUUID(uuid, END_REASON_UNANSWERED);
      finish(uuid);
    }
  });
}

// Shows an incoming call on the system call screen (the app is in the background or killed). Resolves when it's
// answered, declined, ended by the caller (`endSystemCall`) or unanswered after the ringing time (`ringFor`: what's
// left of it, for a call that already rang in the app), which keeps a headless push handler alive meanwhile.
export function showSystemCall(call: SystemCall, ringFor = RING_TIMEOUT): Promise<void> {
  const CallKeep = getCallKeep();

  if (!CallKeep || isRingingOnSystemScreen(call.messageId)) {
    return Promise.resolve();
  }

  rungCallIds.add(call.messageId);

  listenToSystemCalls();
  if (Platform.OS === 'android') {
    CallKeep.registerAndroidEvents();
    CallKeep.setAvailable(true);
  }

  const uuid = newUuid();
  const done = track(uuid, call, ringFor);

  CallKeep.displayIncomingCall(uuid, call.peerName, call.peerName, 'generic', call.isVideo);
  return done;
}

function track(uuid: string, call: SystemCall, ringFor: number): Promise<void> {
  return new Promise((resolve) => {
    // A JS timer: it only runs while the push handler's background task does, which `firebase.json` gives 90 s
    // (React Native Firebase's default, 60 s, ended the task first and the call rang for good)
    // Unanswered: missed for the caller too, as an in-app ring does (`startIncomingTimeout`). Otherwise a caller whose
    // own timer didn't run (their app in the background) kept the call and answered every call to them busy.
    const timer = setTimeout(() => {
      getCallKeep()?.reportEndCallWithUUID(uuid, END_REASON_UNANSWERED);
      finish(uuid);
      notifyMissed(call);
      setCallStatusOverRest(call.rid, call.messageId, missedCallStatus(call.isVideo)).catch(() => undefined);
    }, ringFor);

    const statusCheck = setInterval(() => {
      checkCallStatus(uuid).catch(() => undefined);
    }, STATUS_CHECK_INTERVAL);

    calls.set(uuid, { ...call, settle: resolve, timer, statusCheck, shownAt: Date.now() });
  });
}

// iOS VoIP push (`modules/voip-push`): the call is already on the CallKit screen while JavaScript decides about it.
// Its answer or decline is held until then.
export function holdSystemCallEvents(uuid: string) {
  adopting.set(uuid, []);
}

// It rings: tracked as if `showSystemCall` had shown it, then the answer or decline made meanwhile applies
export function adoptSystemCall(uuid: string, call: SystemCall) {
  const meanwhile = adopting.get(uuid) ?? [];

  adopting.delete(uuid);
  rungCallIds.add(call.messageId);
  listenToSystemCalls();
  // Not awaited: it settles once answered, declined or given up
  track(uuid, call, RING_TIMEOUT);
  meanwhile.forEach((action) => (action === 'answer' ? onAnswer(uuid) : onEnd(uuid)));
}

// It shouldn't ring (busy, already rung, not a call start): iOS only allows ending it once it has been shown
export function dropSystemCall(uuid: string) {
  adopting.delete(uuid);
  getCallKeep()?.reportEndCallWithUUID(uuid, END_REASON_UNANSWERED);
}

// The caller hung up, or the call was answered or refused elsewhere: take it off the system call screen
// `missed`: the caller gave up before it was answered, so it's notified as a missed call
export function endSystemCall(messageId: string, { missed = false } = {}) {
  const CallKeep = getCallKeep();

  calls.forEach((call, uuid) => {
    if (call.messageId === messageId) {
      CallKeep?.reportEndCallWithUUID(uuid, END_REASON_UNANSWERED);
      finish(uuid);
      if (missed) {
        notifyMissed(call);
      }
    }
  });
}

// Run headless, the translations come back with the store's rehydration
function notifyMissed(call: SystemCall) {
  waitForRehydration()
    .then(() => showMissedCallNotification(callInfo(call)))
    .catch(() => undefined);
}
