import { AppState } from 'react-native';

import { chatSocket } from '@/chat/chat-socket';
import {
  type ChatAuth,
  chatContactGroup,
  type ChatSubscription,
  getLastMessage,
  getSubscriptions,
  getUserPresence,
  markRoomRead,
  selectChatUrls,
  toChatMessage,
} from '@/chat/rocketchat-api';
import type { RootState } from '@/store';
import { chatApi } from '@/store/api/chat-api';
import { userApi } from '@/store/api/user-api';
import {
  chatRetryChanged,
  loadingEarlierChanged,
  roomsLoading,
  selectActiveChatRoomId,
  selectChatAuth,
} from '@/store/chat-connection-slice';
import {
  historyLoaded,
  messageReceived,
  olderHistoryLoaded,
  roomRead,
  roomsLoaded,
  selectChatRoom,
  selectChatRooms,
} from '@/store/chat-slice';
import { selectIsHealthWorker } from '@/store/session-slice';
import { createAppAsyncThunk } from '@/store/thunk';
import { selectProfile } from '@/store/user-slice';
import type { ChatContact, ChatMessage, ChatRoom, RocketChatMessage } from '@/types/chat';

// The room is open on screen and the app in the foreground (a chat left open in the background isn't being read)
const isViewingRoom = (state: RootState, rid: string) =>
  AppState.currentState === 'active' && selectActiveChatRoomId(state) === rid;

// Presence and the last message are two requests per room, and a health worker can have many rooms: at most this
// many at once (Rocket.Chat rate-limits its REST API)
const ROOM_REQUEST_CONCURRENCY = 5;

async function mapWithConcurrency<T, R>(items: T[], limit: number, task: (item: T) => Promise<R>) {
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;

      results[index] = await task(items[index]);
    }
  };

  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

// A contact's room, or null when Rocket.Chat has no direct room with them. `lastMessage` undefined: its request
// failed (the saved preview is kept).
async function buildRoom(
  apiUrl: string | undefined,
  auth: ChatAuth,
  contact: ChatContact,
  subscriptions: ChatSubscription[],
): Promise<(Omit<ChatRoom, 'lastMessage'> & { lastMessage: ChatMessage | null | undefined }) | null> {
  const chatUserId = contact.chat_user_id;
  // A direct room's subscription is named after the other user (its id says nothing since Rocket.Chat 8); never match
  // a channel or group
  const subscription = chatUserId
    ? subscriptions.find((item) => item.t === 'd' && item.name === contact.identity)
    : undefined;

  if (!chatUserId || !subscription) {
    return null;
  }

  const [status, lastMessage] = await Promise.all([
    getUserPresence(apiUrl, auth, contact.identity),
    getLastMessage(apiUrl, auth, subscription.rid),
  ]);

  return {
    rid: subscription.rid,
    name: `${contact.last_name} ${contact.first_name}`,
    professionId: contact.profession_id,
    group: chatContactGroup(contact.identity),
    unreads: subscription.unread ?? 0,
    contact: { _id: chatUserId, username: contact.identity, status: status ?? 'offline' },
    messages: [],
    lastMessage: lastMessage ? toChatMessage(lastMessage) : lastMessage,
  };
}

let latestRoomsRequest = 0;

// Needs the chat login (`auth`) and a real API session. A failed request keeps the saved rooms.
export const loadChatRooms = createAppAsyncThunk('chat/loadRooms', async (_: void, { dispatch, getState }) => {
  const state = getState();
  const auth = selectChatAuth(state);
  const profile = selectProfile(state);

  if (!auth || !profile) {
    return false;
  }

  const requestId = ++latestRoomsRequest;
  const { apiUrl } = selectChatUrls(state);
  // A newer load started, or another account signed in meanwhile
  const isStale = () =>
    requestId !== latestRoomsRequest || selectProfile(getState())?.chat_user_id !== profile.chat_user_id;

  const getContacts = async () => {
    const options = { subscribe: false, forceRefetch: true } as const;

    if (selectIsHealthWorker(state)) {
      const lists = await Promise.all([
        dispatch(chatApi.endpoints.getChatPatients.initiate(undefined, options)).unwrap(),
        dispatch(chatApi.endpoints.getChatTherapists.initiate(undefined, options)).unwrap(),
        dispatch(chatApi.endpoints.getChatPhcWorkers.initiate(undefined, options)).unwrap(),
      ]);

      return lists.flat();
    }

    // The care team as the server has it now: the profile saved at sign-in misses anyone assigned since, whose
    // messages and calls would have no room. A failed request, or a server without the endpoint, keeps the saved one.
    const current = await dispatch(userApi.endpoints.getPatientProfile.initiate(undefined, options))
      .unwrap()
      .catch(() => undefined);
    const careTeam = current?.identity === profile.identity ? current : profile;
    const ids = [
      careTeam.therapist_id,
      careTeam.phc_worker_id,
      ...(careTeam.secondary_therapists ?? []),
      ...(careTeam.supplementary_phc_workers ?? []),
    ].filter((id): id is number => typeof id === 'number');

    return ids.length ? dispatch(chatApi.endpoints.getChatCareTeam.initiate(ids, options)).unwrap() : [];
  };

  dispatch(roomsLoading(true));
  try {
    const [subscriptions, contacts] = await Promise.all([
      getSubscriptions(apiUrl, auth),
      // A failed contact list would drop a whole group of rooms: treat it as a failed load
      getContacts().catch(() => null),
    ]);

    if (!subscriptions.ok || !contacts) {
      return false;
    }

    const built = (
      await mapWithConcurrency(contacts, ROOM_REQUEST_CONCURRENCY, (contact) =>
        buildRoom(apiUrl, auth, contact, subscriptions.data),
      )
    ).filter((room) => room !== null);

    if (isStale()) {
      return false;
    }

    // Read after the awaits: messages may have streamed in, or a room been opened, while this loaded
    const current = getState();
    const previousRooms = selectChatRooms(current);
    const rooms = built.map((room): ChatRoom => {
      const previous = previousRooms.find((item) => item.rid === room.rid);
      const merged: ChatRoom = {
        ...room,
        // Saved history stays until a history load replaces it, so it's readable offline
        messages: previous?.messages ?? [],
        hasMoreHistory: previous?.hasMoreHistory,
        lastMessage: room.lastMessage ?? null,
      };

      // The preview and unread count are from the start of this load; a message streamed in since (or still
      // sending) is newer, so the preview never goes backwards
      const previousLast = previous?.lastMessage;

      if (
        previous &&
        previousLast &&
        previousLast._id !== room.lastMessage?._id &&
        (room.lastMessage === undefined ||
          previousLast.pending ||
          previousLast.createdAt > (room.lastMessage?.createdAt ?? 0))
      ) {
        merged.lastMessage = previousLast;
        merged.unreads = Math.max(room.unreads, previous.unreads);
      }

      if (isViewingRoom(current, room.rid)) {
        merged.unreads = 0;
      }

      return merged;
    });

    dispatch(roomsLoaded(rooms));
    return true;
  } finally {
    if (requestId === latestRoomsRequest) {
      dispatch(roomsLoading(false));
    }
  }
});

export const markChatRoomRead = createAppAsyncThunk(
  'chat/markRoomRead',
  async (rid: string, { dispatch, getState }) => {
    const auth = selectChatAuth(getState());

    dispatch(roomRead(rid));
    if (auth) {
      // Offline this fails quietly; the chat screen marks the room read again when it reconnects
      await markRoomRead(selectChatUrls(getState()).apiUrl, auth, rid);
    }
  },
);

// A burst of incoming messages marks the room read once
const MARK_READ_DEBOUNCE = 1000;
const markReadTimers = new Map<string, ReturnType<typeof setTimeout>>();

const markChatRoomReadSoon = createAppAsyncThunk('chat/markRoomReadSoon', async (rid: string, { dispatch }) => {
  clearTimeout(markReadTimers.get(rid));
  markReadTimers.set(
    rid,
    setTimeout(() => {
      markReadTimers.delete(rid);
      dispatch(markChatRoomRead(rid));
    }, MARK_READ_DEBOUNCE),
  );
});

export const chatMessageReceived = createAppAsyncThunk(
  'chat/messageReceived',
  async (raw: RocketChatMessage, { dispatch, getState }) => {
    const state = getState();
    const message = toChatMessage(raw);
    const room = selectChatRoom(state, message.rid);
    const isOwn = message.userId === selectChatAuth(state)?.userId;

    // A contact who just started a conversation: their room isn't listed yet. Our own message there still leaves the
    // outbox (confirmed).
    if (!room) {
      if (isOwn) {
        dispatch(messageReceived({ message, isOwn, isViewing: false }));
      } else {
        dispatch(loadChatRooms());
      }

      return;
    }

    const isNew = !message.isEdited && !room.messages.some((item) => item._id === message._id);
    const isViewing = isViewingRoom(state, message.rid);

    dispatch(messageReceived({ message, isOwn, isViewing }));

    // Our own messages never count as unread on the server
    if (isViewing && isNew && !isOwn) {
      dispatch(markChatRoomReadSoon(message.rid));
    }
  },
);

export const loadChatHistory = createAppAsyncThunk('chat/loadHistory', async (rid: string, { dispatch }) => {
  if (!chatSocket.isReady) {
    return;
  }

  try {
    const { messages, liveIds, hasMore } = await chatSocket.loadHistory(rid);

    dispatch(historyLoaded({ rid, messages: messages.map(toChatMessage), liveIds, hasMore }));
  } catch {
    // Connection lost; the chat screen loads it again on the next login
  }
});

export const loadEarlierChatHistory = createAppAsyncThunk(
  'chat/loadEarlierHistory',
  async (rid: string, { dispatch, getState }) => {
    const state = getState();
    const room = selectChatRoom(state, rid);
    const oldest = room?.messages[room.messages.length - 1];

    if (!chatSocket.isReady || !room?.hasMoreHistory || !oldest || state.chatConnection.loadingEarlierRoomId) {
      return;
    }

    dispatch(loadingEarlierChanged(rid));
    try {
      const { messages, hasMore } = await chatSocket.loadHistory(rid, oldest.createdAt);

      dispatch(olderHistoryLoaded({ rid, messages: messages.map(toChatMessage), hasMore }));
    } catch {
      // Connection lost; "load earlier" can be tried again
    } finally {
      dispatch(loadingEarlierChanged(null));
    }
  },
);

// Retry shows as loading at least this long (a server that's down fails at once, and a spinner that only flashes
// doesn't say it tried), and at most the longer one, in case the reconnect neither logs in nor finds it down
const RETRY_MIN_SHOWN = 1500;
const RETRY_TIMEOUT = 20_000;
const RETRY_CHECK_EVERY = 250;

let retryRun = 0;

// Retry after the chat server was down: a fresh connection now. The notice stays (with Retry loading) until the chat
// logs in or the server is found down again, whichever comes after the minimum time.
export const retryChatConnection = createAppAsyncThunk(
  'chat/retryConnection',
  async (_: void, { dispatch, getState }) => {
    const run = ++retryRun;
    const startedAt = Date.now();

    dispatch(chatRetryChanged(true));
    chatSocket.reconnect({ force: true });

    // The reconnect clears the down flag first; it's the outcome once it's back, or once the chat has logged in
    const hasOutcome = () => {
      const { auth, isServerDown } = getState().chatConnection;

      return !!auth || isServerDown;
    };

    while (Date.now() - startedAt < RETRY_TIMEOUT) {
      await new Promise((resolve) => setTimeout(resolve, RETRY_CHECK_EVERY));
      if (run !== retryRun) {
        return;
      }

      if (hasOutcome() && Date.now() - startedAt >= RETRY_MIN_SHOWN) {
        break;
      }
    }

    if (run === retryRun) {
      dispatch(chatRetryChanged(false));
    }
  },
);
