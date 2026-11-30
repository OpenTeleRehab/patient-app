import { AppState } from 'react-native';
import { createTransform } from 'redux-persist';

import { decryptSlice, encryptSlice } from '@/store/encrypt-transform';
import type { ChatMessage, ChatRoom } from '@/types/chat';

// Saving the chat. Every change (each message streamed in) would otherwise encrypt and write the whole history, which
// grows without end. So:
// - each room keeps its newest messages only (and every one still waiting to be sent); the rest is on the server
//   (`hasMoreHistory`). Only what's saved is trimmed: rooms in memory keep what was loaded, so "load earlier" works.
// - it's encrypted at most every `THROTTLE` ms, with a trailing save after a burst so the newest state is written,
//   and at once when the outbox or the owner changes (what's typed offline must not wait) or the app leaves the
//   foreground.

const MESSAGES_KEPT_PER_ROOM = 100;
const THROTTLE = 2000;

type ChatPersistState = { ownerId: string | null; rooms: ChatRoom[]; outbox: ChatMessage[] };

// Exported for tests
const trimRoom = (room: ChatRoom): ChatRoom => {
  if (room.messages.length <= MESSAGES_KEPT_PER_ROOM) {
    return room;
  }

  const messages = room.messages.filter((message, index) => index < MESSAGES_KEPT_PER_ROOM || message.pending);

  return { ...room, messages, hasMoreHistory: true };
};

let saved: { encrypted: string; at: number; outbox: ChatMessage[]; ownerId: string | null } | undefined;
let trailingTimer: ReturnType<typeof setTimeout> | undefined;
let forceNext = false;
// Set by the store: makes redux-persist save the chat again (a new slice reference), for the trailing save
let requestSave: (() => void) | undefined;

export const setChatSaveRequester = (request: () => void) => {
  requestSave = request;
};

const saveNow = () => {
  clearTimeout(trailingTimer);
  trailingTimer = undefined;
  forceNext = true;
  requestSave?.();
};

// Leaving the foreground: a deferred save goes now (the app may be killed in the background)
AppState.addEventListener('change', (state) => {
  if (state !== 'active' && trailingTimer) {
    saveNow();
  }
});

export const chatPersistTransform = createTransform<unknown, unknown>(
  (inbound) => {
    const state = inbound as ChatPersistState;
    const now = Date.now();
    const isUrgent = !saved || forceNext || state.outbox !== saved.outbox || state.ownerId !== saved.ownerId;

    if (!isUrgent && saved && now - saved.at < THROTTLE) {
      trailingTimer ??= setTimeout(saveNow, THROTTLE - (now - saved.at));
      return saved.encrypted;
    }

    forceNext = false;
    clearTimeout(trailingTimer);
    trailingTimer = undefined;
    const encrypted = encryptSlice({ ...state, rooms: state.rooms.map(trimRoom) });

    saved = { encrypted, at: now, outbox: state.outbox, ownerId: state.ownerId };
    return encrypted;
  },
  decryptSlice,
  { whitelist: ['chat'] },
);
