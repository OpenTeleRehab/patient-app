import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

// A call is a chat message whose text is its status (`CALL_STATUS`): the caller sends `…_started`, and both sides
// edit that same message as it goes on (accepted, missed, busy, ended). The video itself is a Twilio room named
// after the caller's chat user id.
export type Call = {
  direction: 'incoming' | 'outgoing';
  // incoming / outgoing: ringing; connecting: accepted, waiting for the Twilio token and room; active: in the room
  phase: 'incoming' | 'outgoing' | 'connecting' | 'active';
  messageId: string;
  rid: string;
  // Twilio room: the caller's chat user id
  roomId: string;
  peerName: string;
  isVideo: boolean;
  accessToken: string | null;
  invitations: CallInvitation[];
  // Chosen on the ringing screen, applied when the call is joined
  options: CallOptions;
  // Our call ended unanswered (busy, or missed: declined or not answered in time): the ringing screen says so for a
  // moment before it closes
  unanswered?: 'busy' | 'missed';
  // A short message on the call screen (e.g. "<name> · busy" for an invitation), cleared after a few seconds
  notice?: string | null;
  // When it started ringing (ms; again when the caller starts it again). Its ringing timeout is a JS timer, which
  // Android pauses in the background, so a call can still be in the store after its ringing time (`isCallOver`).
  ringingSince: number;
};

// What starts ringing; the rest is filled in by `callRinging`
export type RingingCall = Omit<Call, 'accessToken' | 'invitations' | 'options' | 'ringingSince'>;

export type CallOptions = {
  isVideoOn: boolean;
  isMuted: boolean;
  isSpeakerOn: boolean;
  // A video call joined from the lock screen, where the camera can't run: it's turned on once the app is opened
  isVideoDeferred?: boolean;
};

// An invitation is a call of its own in the invitee's room (its `…_started` message), joining the same Twilio room
export type CallInvitation = {
  rid: string;
  messageId: string;
  // The invitee's identity; their Twilio identity starts with it (`<identity>###<country>###<name>`)
  username: string;
  // A video call when our camera was on as we invited them (or the call started as one), so an audio call turned
  // video invites to video
  isVideo: boolean;
  // Ringing until they join the room (or accept), or it's missed
  status: 'ringing' | 'joined';
};

// A call answered or declined on the system call screen (CallKeep) while the app couldn't act on it yet: in the
// background or killed, signed out, or before the chat logged in. `CallManager` finishes it once it can.
export type PendingCallAction = {
  action: 'answer' | 'decline';
  messageId: string;
  rid: string;
  isVideo: boolean;
  peerName: string;
  // When it was answered (ms): an answer that couldn't be completed within the ringing time is dropped
  at: number;
  // iOS: the CallKit call it was answered in, kept for the whole call (`beginCallKitCall`)
  callKitUuid?: string;
  // This device already told the caller "accepted" (answered signed out): that status coming back through the chat
  // is our own, not an answer on another device, and mustn't drop the answer (`applyCallStatus`)
  isAcceptSent?: boolean;
  // Answered on the in-app ringing screen while signed out: its camera / speaker / microphone choices, applied once
  // the answer is joined
  options?: CallOptions;
};

// Not persisted: a call doesn't survive the app being closed
type CallState = {
  call: Call | null;
  pending: PendingCallAction | null;
};

const initialState: CallState = {
  call: null,
  pending: null,
};

export const callSlice = createSlice({
  name: 'call',
  initialState,
  reducers: {
    callRinging: {
      reducer(state, action: PayloadAction<RingingCall & { ringingSince: number }>) {
        state.call = {
          ...action.payload,
          accessToken: null,
          invitations: [],
          options: { isVideoOn: action.payload.isVideo, isMuted: false, isSpeakerOn: true },
        };
      },
      prepare: (call: RingingCall) => ({ payload: { ...call, ringingSince: Date.now() } }),
    },
    // The caller started the same call again (a new message, e.g. once we came online): the call follows it, and
    // rings for the new message's time
    callMessageReplaced: {
      reducer(state, action: PayloadAction<{ messageId: string; at: number }>) {
        if (state.call) {
          state.call.messageId = action.payload.messageId;
          state.call.ringingSince = action.payload.at;
        }
      },
      prepare: (messageId: string) => ({ payload: { messageId, at: Date.now() } }),
    },
    callOptionsChanged(state, action: PayloadAction<Partial<CallOptions>>) {
      if (state.call) {
        Object.assign(state.call.options, action.payload);
      }
    },
    invitationSent(state, action: PayloadAction<Omit<CallInvitation, 'status'>>) {
      if (state.call) {
        state.call.invitations = state.call.invitations.filter((item) => item.rid !== action.payload.rid);
        state.call.invitations.push({ ...action.payload, status: 'ringing' });
      }
    },
    // By invitation message (accepted), or by identity (seen in the room)
    invitationJoined(state, action: PayloadAction<{ messageId?: string; username?: string }>) {
      const { messageId, username } = action.payload;

      state.call?.invitations.forEach((item) => {
        if (item.messageId === messageId || item.username === username) {
          item.status = 'joined';
        }
      });
    },
    invitationClosed(state, action: PayloadAction<string>) {
      if (state.call) {
        state.call.invitations = state.call.invitations.filter((item) => item.messageId !== action.payload);
      }
    },
    callUnanswered(state, action: PayloadAction<'busy' | 'missed'>) {
      if (state.call) {
        state.call.unanswered = action.payload;
      }
    },
    callNoticeChanged(state, action: PayloadAction<string | null>) {
      if (state.call) {
        state.call.notice = action.payload;
      }
    },
    callConnecting(state) {
      if (state.call) {
        state.call.phase = 'connecting';
      }
    },
    callTokenReceived(state, action: PayloadAction<string>) {
      if (state.call) {
        state.call.accessToken = action.payload;
      }
    },
    callActive(state) {
      if (state.call) {
        state.call.phase = 'active';
      }
    },
    callFinished(state) {
      state.call = null;
    },
    callActionPending(state, action: PayloadAction<PendingCallAction | null>) {
      state.pending = action.payload;
    },
  },
  selectors: {
    selectCall: (state) => state.call,
    selectPendingCallAction: (state) => state.pending,
  },
});

export const {
  callRinging,
  callOptionsChanged,
  callMessageReplaced,
  callUnanswered,
  callNoticeChanged,
  invitationSent,
  invitationJoined,
  invitationClosed,
  callConnecting,
  callTokenReceived,
  callActive,
  callFinished,
  callActionPending,
} = callSlice.actions;
export const { selectCall, selectPendingCallAction } = callSlice.selectors;
