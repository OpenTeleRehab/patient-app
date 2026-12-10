import { beginCallKitCall, endCallKitCall } from '@/call/callkit';
import { isCallingSupported } from '@/call/native';
import { restoreAppAudio } from '@/call/ringtone';
import { leaveRoom } from '@/call/room';
import { RING_TIMEOUT } from '@/call/system-call';
import { chatSocket } from '@/chat/chat-socket';
import { getErrorMessage } from '@/errors/api-error-message';
import i18n from '@/i18n';
import { showMissedCallNotification } from '@/notifications/missed-call';
import { requestCameraPermission, requestMicrophonePermission, requestVideoCallPermissions } from '@/permissions';
import { callApi } from '@/store/api/call-api';
import {
  callActionPending,
  callConnecting,
  callFinished,
  callNoticeChanged,
  callRinging,
  callTokenReceived,
  callUnanswered,
  type RingingCall,
  selectCall,
} from '@/store/call-slice';
import { selectChatAuth } from '@/store/chat-connection-slice';
import { selectChatRoom } from '@/store/chat-slice';
import { chatMessageReceived, newChatMessageId, notifyRecipient } from '@/store/chat-thunks';
import { selectHasAccessToken } from '@/store/session-slice';
import { createAppAsyncThunk } from '@/store/thunk';
import { toast } from '@/toast';
import { CALL_STATUS, type CallStatus, endedCallStatus, missedCallStatus, type RocketChatMessage } from '@/types/chat';

import { setAnsweredStatus, setCallStatus, setDeclinedStatus } from './status';
import {
  callGuards,
  callTimers,
  invitationTimers,
  NOTICE_SHOWN_FOR,
  stopRinging,
  UNANSWERED_SHOWN_FOR,
} from './timers';

export const finishCall = createAppAsyncThunk('call/finish', async (_: void, { dispatch }) => {
  // First, while the call screen (and its Twilio view) is still there
  leaveRoom();
  stopRinging();
  endCallKitCall();
  restoreAppAudio();
  dispatch(callFinished());
});

// Our call given up while it rang: the other side also gets the status as a push when they're a patient or health
// worker, as the web app does. With their app in the background the chat may not be connected, and the push is
// what takes the call off their system call screen.
export const pushCallStatus = createAppAsyncThunk(
  'call/pushStatus',
  async (
    { messageId, rid, status }: { messageId: string; rid: string; status: CallStatus },
    { dispatch, getState },
  ) => {
    const state = getState();
    const room = selectChatRoom(state, rid);
    const auth = selectChatAuth(state);

    if (room && auth) {
      await dispatch(
        notifyRecipient({
          message: { _id: messageId, rid, text: status, createdAt: Date.now(), userId: auth.userId },
          room,
        }),
      );
    }
  },
);

// A call still in the store after its ringing time, or after showing busy / missed (`isCallOver`): their timers are
// JS timers, which Android pauses in the background. Ended as its timer would have ended it.
export const finishOverCall = createAppAsyncThunk('call/finishOver', async (_: void, { dispatch, getState }) => {
  const call = selectCall(getState());

  if (!call) {
    return;
  }

  if (!call.unanswered) {
    const status = missedCallStatus(call.isVideo);

    setCallStatus(call.messageId, call.rid, status);
    if (call.direction === 'incoming') {
      showMissedCallNotification(call);
    } else {
      dispatch(pushCallStatus({ messageId: call.messageId, rid: call.rid, status }));
    }
  }

  dispatch(finishCall());
});

export const ringIncoming = createAppAsyncThunk('call/ringIncoming', async (call: RingingCall, { dispatch }) => {
  dispatch(callRinging(call));
  dispatch(startIncomingTimeout());
});

// Running out while still ringing means the caller is gone: it's missed
export const startIncomingTimeout = createAppAsyncThunk(
  'call/incomingTimeout',
  async (_: void, { dispatch, getState }) => {
    stopRinging();
    callTimers.ring = setTimeout(() => {
      callTimers.ring = undefined;
      const call = selectCall(getState());

      if (call?.direction === 'incoming' && call.phase === 'incoming') {
        setCallStatus(call.messageId, call.rid, missedCallStatus(call.isVideo));
        showMissedCallNotification(call);
        dispatch(finishCall());
      }
    }, RING_TIMEOUT);
  },
);

export const connectCall = createAppAsyncThunk('call/connect', async (_: void, { dispatch, getState }) => {
  const call = selectCall(getState());

  if (!call) {
    return;
  }

  dispatch(callConnecting());
  // iOS: a CallKit call from here on, which keeps the audio going in the background
  beginCallKitCall({ peerName: call.peerName, isVideo: call.isVideo });
  try {
    const token = await dispatch(callApi.endpoints.getCallAccessToken.initiate(call.roomId)).unwrap();

    if (selectCall(getState())?.messageId === call.messageId) {
      dispatch(callTokenReceived(token));
    }
  } catch (error) {
    toast.error(getErrorMessage(error));
    setCallStatus(call.messageId, call.rid, endedCallStatus(call.isVideo));
    dispatch(finishCall());
  }
});

export const startCall = createAppAsyncThunk(
  'call/start',
  async ({ rid, isVideo }: { rid: string; isVideo: boolean }, { dispatch, getState }) => {
    if (callGuards.isStartingCall) {
      return false;
    }

    callGuards.isStartingCall = true;
    let hasPermission = false;

    try {
      const before = getState();

      if (!selectChatRoom(before, rid) || !selectChatAuth(before) || !chatSocket.isReady || selectCall(before)) {
        return false;
      }

      hasPermission = await (isVideo ? requestVideoCallPermissions() : requestMicrophonePermission());
    } finally {
      callGuards.isStartingCall = false;
    }

    // Checked again after the prompts: a call may have rung meanwhile, or the chat dropped
    const state = getState();
    const room = selectChatRoom(state, rid);
    const auth = selectChatAuth(state);

    if (!hasPermission || !room || !auth || !chatSocket.isReady || selectCall(state)) {
      return false;
    }

    const messageId = newChatMessageId();
    const text = isVideo ? CALL_STATUS.VIDEO_STARTED : CALL_STATUS.AUDIO_STARTED;

    dispatch(
      callRinging({
        direction: 'outgoing',
        phase: 'outgoing',
        messageId,
        rid,
        roomId: auth.userId,
        peerName: room.name,
        isVideo,
      }),
    );

    try {
      const saved = (await chatSocket.sendMessage({ _id: messageId, rid, msg: text })) as RocketChatMessage | undefined;

      if (saved?._id) {
        dispatch(chatMessageReceived(saved));
      }
    } catch {
      toast.error(i18n.t('error.message.network.error'));
      dispatch(finishCall());
      return false;
    }

    // The push rings the other side's phone when the app there isn't open
    dispatch(
      notifyRecipient({
        message: { _id: messageId, rid, text, createdAt: Date.now(), userId: auth.userId },
        room,
      }),
    );

    callTimers.ring = setTimeout(() => {
      const call = selectCall(getState());

      if (call?.messageId === messageId && call.phase === 'outgoing' && !call.unanswered) {
        const status = missedCallStatus(isVideo);

        setCallStatus(messageId, rid, status);
        dispatch(pushCallStatus({ messageId, rid, status }));
        dispatch(showUnanswered('missed'));
      }
    }, RING_TIMEOUT);

    return true;
  },
);

// Without the microphone there's no call; without the camera a video call goes on as audio
export const acceptCall = createAppAsyncThunk('call/accept', async (_: void, { dispatch, getState }) => {
  const call = selectCall(getState());

  if (!call || call.phase !== 'incoming') {
    return;
  }

  // Expo Go has no Twilio: the call keeps ringing (decline still works), and the caller isn't told it was accepted
  if (!isCallingSupported) {
    return;
  }

  // Signed out (or an offline login): the token needs a real session. The answer waits for the sign-in, like one
  // from the system call screen (`completePendingCallAction`), while the caller is still ringing.
  if (!selectHasAccessToken(getState())) {
    const { messageId, rid, isVideo, peerName, options } = call;

    dispatch(callActionPending({ action: 'answer', messageId, rid, isVideo, peerName, options, at: Date.now() }));
    dispatch(finishCall());
    toast.info(i18n.t('call.sign_in_to_join'));
    return;
  }

  if (callGuards.acceptingRid === call.rid) {
    return;
  }

  callGuards.acceptingRid = call.rid;
  let hasMicrophone = false;

  try {
    hasMicrophone = await requestMicrophonePermission();
    // The camera chosen on the ringing screen, not the call's type: an audio call answered with the camera on joins
    // with video
    if (hasMicrophone && call.options.isVideoOn) {
      await requestCameraPermission();
    }
  } finally {
    callGuards.acceptingRid = undefined;
  }

  // Checked again after the prompts: the caller may have given up (missed) or answered elsewhere, or a second tap
  // got here first. The same caller ringing again meanwhile (`callMessageReplaced`) is still this call.
  const current = selectCall(getState());

  if (
    !current ||
    current.phase !== 'incoming' ||
    current.direction !== 'incoming' ||
    current.rid !== call.rid ||
    current.roomId !== call.roomId
  ) {
    return;
  }

  if (!hasMicrophone) {
    dispatch(declineCall());
    return;
  }

  stopRinging();
  setAnsweredStatus(current.messageId, current.rid);
  dispatch(connectCall());
});

export const declineCall = createAppAsyncThunk('call/decline', async (_: void, { dispatch, getState }) => {
  const call = selectCall(getState());

  if (call) {
    setDeclinedStatus(call.messageId, call.rid, call.isVideo);
  }

  dispatch(finishCall());
});

// Our call ended unanswered: the ringing screen says busy or missed for a moment (a toast can't show over it), then
// closes
export const showUnanswered = createAppAsyncThunk(
  'call/showUnanswered',
  async (outcome: 'busy' | 'missed', { dispatch, getState }) => {
    const call = selectCall(getState());

    if (!call) {
      return;
    }

    stopRinging();
    dispatch(callUnanswered(outcome));
    setTimeout(() => {
      if (selectCall(getState())?.messageId === call.messageId) {
        dispatch(finishCall());
      }
    }, UNANSWERED_SHOWN_FOR);
  },
);

// A short message on the call screen, which toasts can't show over
export const showCallNotice = createAppAsyncThunk('call/showNotice', async (text: string, { dispatch }) => {
  clearTimeout(callTimers.notice);
  dispatch(callNoticeChanged(text));
  callTimers.notice = setTimeout(() => dispatch(callNoticeChanged(null)), NOTICE_SHOWN_FOR);
});

// Hangs up: still ringing (our own call) it's missed for the other side, otherwise ended.
// Invitations still ringing are missed for their invitees, and those who joined are told it ended.
// Resolves once the statuses are sent, which the app being closed during a call waits for (`app-closed.ts`).
export const endCall = createAppAsyncThunk('call/end', async (_: void, { dispatch, getState }) => {
  const call = selectCall(getState());
  const sent: Promise<unknown>[] = [];

  // Already answered busy or missed: nothing to tell the other side
  if (call && !call.unanswered) {
    const isRinging = call.phase === 'outgoing';
    const status = isRinging ? missedCallStatus(call.isVideo) : endedCallStatus(call.isVideo);

    sent.push(setCallStatus(call.messageId, call.rid, status));
    if (isRinging) {
      sent.push(dispatch(pushCallStatus({ messageId: call.messageId, rid: call.rid, status })));
    }

    call.invitations.forEach((invitation) => {
      const isInvitationRinging = invitation.status === 'ringing';
      const invitationStatus = isInvitationRinging
        ? missedCallStatus(invitation.isVideo)
        : endedCallStatus(invitation.isVideo);

      sent.push(setCallStatus(invitation.messageId, invitation.rid, invitationStatus));
      if (isInvitationRinging) {
        sent.push(
          dispatch(pushCallStatus({ messageId: invitation.messageId, rid: invitation.rid, status: invitationStatus })),
        );
      }
    });
  }

  invitationTimers.forEach((timer) => clearTimeout(timer));
  invitationTimers.clear();
  dispatch(finishCall());
  await Promise.all(sent);
});
