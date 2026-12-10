import { AppState } from 'react-native';

import { beginCallKitCall, dropCallKitCall } from '@/call/callkit';
import { rungCallIds } from '@/call/rung-calls';
import {
  canShowSystemCall,
  endSystemCall,
  endSystemCallsInRoom,
  isRingingOnSystemScreen,
  RING_TIMEOUT,
  showSystemCall,
  systemCallRooms,
} from '@/call/system-call';
import { chatSocket } from '@/chat/chat-socket';
import i18n from '@/i18n';
import { showMissedCallNotification } from '@/notifications/missed-call';
import { hasMicrophonePermission, requestMicrophonePermission, requestVideoCallPermissions } from '@/permissions';
import type { RootState } from '@/store';
import {
  callActionPending,
  callConnecting,
  callMessageReplaced,
  callOptionsChanged,
  callRinging,
  callTokenReceived,
  invitationClosed,
  invitationJoined,
  type PendingCallAction,
  selectCall,
  selectPendingCallAction,
} from '@/store/call-slice';
import { selectChatAuth } from '@/store/chat-connection-slice';
import { selectChatRoom, selectChatRooms } from '@/store/chat-slice';
import { loadChatRooms } from '@/store/chat-thunks';
import { createAppAsyncThunk } from '@/store/thunk';
import { selectProfile } from '@/store/user-slice';
import { CALL_STATUS, type ChatMessage, isCallStart, isMissedCall, type RocketChatMessage } from '@/types/chat';
import { canJoinAnswer, isAnswerCalledOff } from '@/utils/call-answer';
import { type CallStatusMessage, isEndedByCaller } from '@/utils/call-end';
import { type CallStartDecision, decideCallStart, isCallOver } from '@/utils/call-start';
import type { VoipCall } from '@/utils/voip-call';

import {
  connectCall,
  finishCall,
  finishOverCall,
  ringIncoming,
  showCallNotice,
  showUnanswered,
  startIncomingTimeout,
} from './actions';
import { setAnsweredStatus, setCallStatus, setDeclinedStatus } from './status';
import { callGuards, invitationTimers, stopRinging } from './timers';

// The caller of a direct room. Undefined when the room isn't listed and its id doesn't say: only rooms from before
// Rocket.Chat 8 have the two chat user ids joined as their id.
const otherUserOf = (state: RootState, rid: string) => {
  const room = selectChatRoom(state, rid);
  // The saved profile's when the chat isn't logged in yet (a push that started the app)
  const ownId = selectChatAuth(state)?.userId ?? selectProfile(state)?.chat_user_id;

  if (room) {
    return room.contact._id;
  }

  return ownId && rid.includes(ownId) ? rid.replace(ownId, '') : undefined;
};

// A call message from the chat stream
export const handleCallMessage = createAppAsyncThunk(
  'call/handleMessage',
  async (raw: RocketChatMessage, { dispatch, getState }) => {
    const text = raw.msg ?? '';

    // Rings in Expo Go too, so the ringing screen can be tried there (joining needs a development build: `acceptCall`)
    if (!text.startsWith('jitsi_call')) {
      return;
    }

    const ownId = selectChatAuth(getState())?.userId;

    if (!isCallStart(text)) {
      await dispatch(applyCallStatus({ ...raw, byOwnAccount: !!raw.editedBy && raw.editedBy._id === ownId }));
      return;
    }

    if (raw.u._id === ownId) {
      return;
    }

    const decision = await dispatch(handleCallStart({ _id: raw._id, rid: raw.rid, senderId: raw.u._id })).unwrap();

    // In the background the push rings the system call screen instead; opening the app then rings it here too
    // (`ringWaitingCall`)
    if (decision !== 'ring' || AppState.currentState !== 'active') {
      return;
    }

    rungCallIds.add(raw._id);
    dispatch(
      ringIncoming({
        direction: 'incoming',
        phase: 'incoming',
        messageId: raw._id,
        rid: raw.rid,
        roomId: raw.u._id,
        // A contact added since the rooms loaded (a new supplementary health worker or therapist: the patient's care
        // team comes from the profile saved at sign-in) has no room yet: the sender's chat name, never their identity
        peerName: selectChatRoom(getState(), raw.rid)?.name || raw.u.name || raw.u.username || '',
        isVideo: text === CALL_STATUS.VIDEO_STARTED,
      }),
    );
  },
);

type CallStart = {
  _id: string;
  rid: string;
  // The caller; undefined for a push, which only the other side of the room sends us
  senderId?: string;
};

// A call start from someone else, from the chat stream or a push: busy, or the same caller starting again, is
// handled here; 'ring' is left to the caller (in the app, or on the system call screen). 'ignore': already handled.
export const handleCallStart = createAppAsyncThunk(
  'call/handleStart',
  async (start: CallStart, { dispatch, getState }): Promise<CallStartDecision | 'ignore'> => {
    const state = getState();
    const call = selectCall(state);
    const pending = selectPendingCallAction(state);

    if (call?.messageId === start._id || pending?.messageId === start._id || rungCallIds.has(start._id)) {
      return 'ignore';
    }

    const now = Date.now();
    const decision = decideCallStart({
      ...start,
      call,
      pending,
      systemCallRooms: systemCallRooms(),
      now,
      ringTimeout: RING_TIMEOUT,
    });

    // Left over in the store (its timer didn't run in the background): ended as its timer would have, so it doesn't
    // answer this call busy
    if (call && isCallOver(call, now, RING_TIMEOUT)) {
      await dispatch(finishOverCall());
    }

    if (decision === 'follow-answer' && pending) {
      rungCallIds.add(start._id);
      dispatch(callActionPending({ ...pending, messageId: start._id, isAcceptSent: false }));
    } else if (decision === 'follow-call' && call) {
      rungCallIds.add(start._id);
      dispatch(callMessageReplaced(start._id));
      // Already answered: the caller waits on the new message, so it's accepted there too. Still ringing: it rings
      // for the new message's time.
      if (call.phase !== 'incoming') {
        setAnsweredStatus(start._id, start.rid);
      } else {
        dispatch(startIncomingTimeout());
      }
    } else if (decision === 'busy') {
      // The stream and the push may both say so; the same status twice is harmless
      await setCallStatus(start._id, start.rid, CALL_STATUS.BUSY);
    } else {
      // The caller starting again while their earlier call rings on the system call screen
      endSystemCallsInRoom(start.rid);
    }

    return decision;
  },
);

// iOS: a call push that came with the app open, not shown on the CallKit screen. The chat stream usually brings the
// call too, and whichever is first rings it; the push also rings it while the chat is reconnecting.
export const ringPushedCall = createAppAsyncThunk(
  'call/ringPushed',
  async (pushed: VoipCall, { dispatch, getState }) => {
    const { messageId, rid, isVideo, peerName } = pushed;
    const decision = await dispatch(handleCallStart({ _id: messageId, rid })).unwrap();

    if (decision !== 'ring') {
      return;
    }

    // A room new since the rooms last loaded: its caller, whose id names the call's room, is only known from the list
    if (!otherUserOf(getState(), rid)) {
      await dispatch(loadChatRooms());
    }

    const state = getState();

    // Rung from the chat stream meanwhile, or another call came first
    if (rungCallIds.has(messageId) || selectCall(state) || selectPendingCallAction(state)) {
      return;
    }

    const callerId = otherUserOf(state, rid);

    // Left the app meanwhile, or the caller is still unknown: better on the system call screen than not at all
    if (!callerId || AppState.currentState !== 'active') {
      // Not awaited: it settles once answered, declined or given up
      showSystemCall(pushed);
      return;
    }

    rungCallIds.add(messageId);
    dispatch(
      ringIncoming({
        direction: 'incoming',
        phase: 'incoming',
        messageId,
        rid,
        roomId: callerId,
        peerName: selectChatRoom(state, rid)?.name || peerName,
        isVideo,
      }),
    );
  },
);

// A call's new status, from the chat stream or a push (no sender: only the other side of the room sends us one)
export const applyCallStatus = createAppAsyncThunk(
  'call/applyStatus',
  async (update: CallStatusMessage, { dispatch, getState }) => {
    const text = update.msg ?? '';
    const state = getState();
    const call = selectCall(state);

    // Answered on the system call screen and waiting (for the PIN), but the caller gave up meanwhile: the answered
    // CallKit call would otherwise stay on the lock screen with nobody in it. Dropping the answer also takes the
    // "sign in to join" notice and notification away (`CallManager`); it's notified as a missed call.
    const pending = selectPendingCallAction(state);

    if (pending && isAnswerCalledOff(pending, update._id, text)) {
      dispatch(callActionPending(null));
      dropAnswer(pending);
      return;
    }

    const isMissed = isMissedCall(text) && !update.byOwnAccount;

    // Answered, refused or ended: no longer ringing on the system call screen either (missed: notified)
    endSystemCall(update._id, { missed: isMissed });

    // Answered on another of our devices while an answer or decline made here waits (for the PIN, or the chat): it's
    // dropped, so it neither joins the call a second time nor marks the answered call missed, which ended it. Not when
    // this device sent "accepted" itself (answered signed out): the chat brings our own edit back, and dropping it
    // left the patient out of the call after the PIN.
    if (text === CALL_STATUS.ACCEPTED && pending?.messageId === update._id && !pending.isAcceptSent) {
      if (pending.callKitUuid) {
        dropCallKitCall(pending.callKitUuid);
      }

      dispatch(callActionPending(null));
    }

    const invitation = call?.invitations.find((item) => item.messageId === update._id);

    if (invitation) {
      if (text === CALL_STATUS.ACCEPTED) {
        dispatch(invitationJoined({ messageId: update._id }));
      } else {
        // Busy, or declined (missed): said on the call screen, which a toast can't show over
        if (text === CALL_STATUS.BUSY || isMissedCall(text)) {
          const name = selectChatRoom(state, invitation.rid)?.name;

          dispatch(showCallNotice(`${name ? `${name} · ` : ''}${i18n.t(text)}`));
        }

        clearTimeout(invitationTimers.get(update._id));
        invitationTimers.delete(update._id);
        dispatch(invitationClosed(update._id));
      }

      return;
    }

    if (isEndedByCaller(call, update)) {
      dispatch(finishCall());
      return;
    }

    // Not ours, or ours is already showing busy / missed (e.g. the echo of our own "missed" after the ringing time)
    if (!call || call.messageId !== update._id || call.unanswered) {
      return;
    }

    if (text === CALL_STATUS.ACCEPTED) {
      if (call.phase === 'outgoing') {
        stopRinging();
        dispatch(connectCall());
      } else if (call.phase === 'incoming') {
        // Answered on another device
        dispatch(finishCall());
      }
    } else if (text === CALL_STATUS.BUSY) {
      dispatch(showUnanswered('busy'));
    } else if (call.direction === 'outgoing' && call.phase === 'outgoing' && isMissedCall(text)) {
      // Declined before answering
      dispatch(showUnanswered('missed'));
    } else if (call.direction === 'outgoing' && call.invitations.some((item) => item.status === 'joined')) {
      // The first person hung up, but others we invited may still be in the call: it ends when the last one leaves
      // (`ActiveCall`)
    } else {
      // Missed or ended by the other side. Still ringing here: we missed it.
      if (call.direction === 'incoming' && call.phase === 'incoming' && isMissed) {
        showMissedCallNotification(call);
      }

      dispatch(finishCall());
    }
  },
);

// Ringing in the app when it leaves the foreground: the ringtone can't be heard from the background, and the ring
// timer (a JS timer) stops there, which left the call in the store and answered later calls busy. The system call
// screen rings it for what's left of the ringing time; coming back to the app moves it back (`ringWaitingCall`).
export const handOverRingingCall = createAppAsyncThunk('call/handOver', async (_: void, { dispatch, getState }) => {
  const call = selectCall(getState());

  // Not while Accept's permission prompts are open, which on Android send the app to the background too
  if (
    call?.direction !== 'incoming' ||
    call.phase !== 'incoming' ||
    call.unanswered ||
    callGuards.acceptingRid === call.rid ||
    !canShowSystemCall()
  ) {
    return;
  }

  const ringFor = RING_TIMEOUT - (Date.now() - call.ringingSince);

  if (ringFor <= 0) {
    await dispatch(finishOverCall());
    return;
  }

  const { messageId, rid, isVideo, peerName } = call;

  dispatch(finishCall());
  // Not awaited: it settles once answered, declined or given up
  showSystemCall({ messageId, rid, isVideo, peerName }, ringFor);
});

// Finishes what was done on the system call screen once the chat is logged in and the session is real: an answer
// becomes the in-app call (if still within the ringing time), a decline is marked missed
export const completePendingCallAction = createAppAsyncThunk(
  'call/completePending',
  async (_: void, { dispatch, getState }) => {
    const state = getState();
    const pending = selectPendingCallAction(state);

    if (!pending || !chatSocket.isReady || callGuards.acceptingRid === pending.rid) {
      return;
    }

    if (pending.action === 'decline') {
      dispatch(callActionPending(null));
      setDeclinedStatus(pending.messageId, pending.rid, pending.isVideo);
      return;
    }

    if (!canJoinPendingAnswer(state, pending)) {
      dropAnswer(pending);
      dispatch(callActionPending(null));
      return;
    }

    // Already answered: it goes straight to connecting, never through the in-app ringing screen, which rang (tone,
    // vibration, Accept / Decline) like a second incoming call while the permission prompts were open. The answer
    // stays pending meanwhile, so another caller still gets busy and the same caller starting again is followed.
    callGuards.acceptingRid = pending.rid;
    let hasMicrophone = false;

    try {
      // A room new since the rooms last loaded: its caller, whose id names the call's room, is only known from the list
      if (!otherUserOf(state, pending.rid)) {
        await dispatch(loadChatRooms());
      }

      hasMicrophone = await requestMicrophonePermission();
      if (hasMicrophone && (pending.options?.isVideoOn ?? pending.isVideo)) {
        await requestVideoCallPermissions();
      }
    } finally {
      callGuards.acceptingRid = undefined;
    }

    // Checked again after the prompts: hung up on the lock screen (now a decline), given up by the caller, or
    // followed to a new message of the same caller
    const after = getState();
    const answer = selectPendingCallAction(after);

    if (answer?.action !== 'answer' || answer.rid !== pending.rid) {
      if (answer?.action === 'decline') {
        dispatch(callActionPending(null));
        setDeclinedStatus(answer.messageId, answer.rid, answer.isVideo);
      }

      return;
    }

    dispatch(callActionPending(null));

    const callerId = otherUserOf(after, answer.rid);

    if (!callerId || !canJoinPendingAnswer(after, answer)) {
      dropAnswer(answer);
      return;
    }

    if (!hasMicrophone) {
      if (answer.callKitUuid) {
        dropCallKitCall(answer.callKitUuid);
      }

      setDeclinedStatus(answer.messageId, answer.rid, answer.isVideo);
      return;
    }

    rungCallIds.add(answer.messageId);
    dispatch(
      callRinging({
        direction: 'incoming',
        phase: 'connecting',
        messageId: answer.messageId,
        rid: answer.rid,
        roomId: callerId,
        peerName: selectChatRoom(after, answer.rid)?.name ?? answer.peerName,
        isVideo: answer.isVideo,
      }),
    );

    if (answer.options) {
      dispatch(callOptionsChanged(answer.options));
    }

    setAnsweredStatus(answer.messageId, answer.rid);
    // iOS: carry on in the CallKit call it was answered in (`connectCall` then keeps it)
    beginCallKitCall({ peerName: answer.peerName, isVideo: answer.isVideo, uuid: answer.callKitUuid });
    await dispatch(connectCall());
  },
);

// iOS, a call answered on the lock screen without a session (the app was closed): joined at once, audio only, with
// the Twilio token for the call's room that the server put in its VoIP push, so neither the PIN nor a session is
// needed on the locked phone. False when it can't be (another call on, or no microphone permission, which can't be
// asked on the lock screen): it then waits for the PIN like any other answer. "Accepted" was sent with the answer.
export const joinWithPushToken = createAppAsyncThunk(
  'call/joinWithPushToken',
  async (
    answer: {
      messageId: string;
      rid: string;
      isVideo: boolean;
      peerName: string;
      callToken: string;
      callKitUuid: string;
    },
    { dispatch, getState },
  ) => {
    if (!(await hasMicrophonePermission())) {
      return false;
    }

    const state = getState();

    if (selectCall(state)) {
      return false;
    }

    rungCallIds.add(answer.messageId);
    dispatch(
      callRinging({
        direction: 'incoming',
        phase: 'connecting',
        messageId: answer.messageId,
        rid: answer.rid,
        // Not needed to join: the push's token names the call's room
        roomId: otherUserOf(state, answer.rid) ?? '',
        peerName: selectChatRoom(state, answer.rid)?.name ?? answer.peerName,
        isVideo: answer.isVideo,
      }),
    );

    // Audio only: nobody can see the screen of a locked phone, and the camera can't run there. A video call turns it
    // on once the patient opens the app (`useTwilioRoom`).
    dispatch(callOptionsChanged({ isVideoOn: false, isVideoDeferred: answer.isVideo }));
    // Carries on in the CallKit call it was answered in, which keeps its audio going with the phone locked
    beginCallKitCall({ peerName: answer.peerName, isVideo: answer.isVideo, uuid: answer.callKitUuid });
    dispatch(callConnecting());
    dispatch(callTokenReceived(answer.callToken));

    return true;
  },
);

function canJoinPendingAnswer(state: RootState, pending: PendingCallAction) {
  const room = selectChatRoom(state, pending.rid);
  const message =
    room?.messages.find((item) => item._id === pending.messageId) ??
    (room?.lastMessage?._id === pending.messageId ? room.lastMessage : undefined);

  return canJoinAnswer({
    pending,
    messageText: message?.text,
    hasOtherCall: !!selectCall(state),
    now: Date.now(),
    ringTimeout: RING_TIMEOUT,
  });
}

// Answered, but it couldn't be joined in time (e.g. signing in took too long)
function dropAnswer(pending: PendingCallAction) {
  if (pending.callKitUuid) {
    dropCallKitCall(pending.callKitUuid);
  }

  showMissedCallNotification(pending);
}

// Opening the app while a call to us still rings (it started with the app in the background or closed, so the
// chat stream never delivered it here): it rings in the app, and no longer on the system call screen. A room's last
// message is the call when it's a start from the other side, sent within the ringing time. Run when the app comes
// to the foreground and when the rooms reload (each chat login).
export const ringWaitingCall = createAppAsyncThunk('call/ringWaiting', async (_: void, { dispatch, getState }) => {
  const state = getState();

  if (AppState.currentState !== 'active' || selectCall(state) || selectPendingCallAction(state)) {
    return;
  }

  const ownId = selectChatAuth(state)?.userId ?? selectProfile(state)?.chat_user_id;
  const now = Date.now();
  // Either way round: the message's time is the server's, which may not agree with the phone's clock
  const isRinging = (message: ChatMessage) =>
    isCallStart(message.text) &&
    message.userId !== ownId &&
    // Not again once rung, unless it's still ringing on the system call screen: moving it here isn't ringing it again
    (!rungCallIds.has(message._id) || isRingingOnSystemScreen(message._id)) &&
    Math.abs(now - message.createdAt) < RING_TIMEOUT;
  const room = selectChatRooms(state).find((item) => item.lastMessage && isRinging(item.lastMessage));
  const message = room?.lastMessage;

  if (!room || !message) {
    return;
  }

  rungCallIds.add(message._id);
  endSystemCall(message._id);
  dispatch(
    ringIncoming({
      direction: 'incoming',
      phase: 'incoming',
      messageId: message._id,
      rid: room.rid,
      roomId: message.userId,
      peerName: room.name,
      isVideo: message.text === CALL_STATUS.VIDEO_STARTED,
    }),
  );
});
