import { createSlice, original, type PayloadAction } from '@reduxjs/toolkit';

import { accountDeleted } from '@/store/account-slice';
import type { ChatMessage, ChatRoom, ChatUserStatus } from '@/types/chat';

// Persisted and kept on logout, so the same user reads chats offline and nothing typed offline is lost
type ChatState = {
  // Chat user the saved data belongs to; another account signing in drops it (`chatOwnerChanged`)
  ownerId: string | null;
  rooms: ChatRoom[];
  // Messages written here that the server hasn't confirmed: texts until their echo (or a history load) shows them,
  // attachments until uploaded. Sent again on every chat login, under the same id, so they can't duplicate.
  outbox: ChatMessage[];
};

const initialState: ChatState = {
  ownerId: null,
  rooms: [],
  outbox: [],
};

const findRoom = (state: ChatState, rid: string) => state.rooms.find((room) => room.rid === rid);

// A queued attachment whose posted message is among these (by the stored file's id): the server's copy can arrive,
// streamed or in a history load, before the reply that confirms the upload, and both would show until then
const isPostedUpload = (item: ChatMessage, uploadIds: Set<string>) =>
  !!item.localFile?.uploadId && uploadIds.has(item.localFile.uploadId);

const uploadIdsOf = (messages: ChatMessage[]) =>
  new Set(messages.flatMap((item) => (item.file?.uploadId ? [item.file.uploadId] : [])));

export const chatSlice = createSlice({
  name: 'chat',
  initialState,
  reducers: {
    chatOwnerChanged(state, action: PayloadAction<string>) {
      // Saved before ownership was known (migrated data): almost certainly this user's, so keep it.
      // Otherwise another account: their queued messages must not be sent from this one.
      if (state.ownerId !== null && state.ownerId !== action.payload) {
        state.rooms = [];
        state.outbox = [];
      }

      state.ownerId = action.payload;
    },
    // Nothing changes but the slice's reference, so redux-persist saves it again: the trailing save of a throttled
    // burst (`chat-persist.ts`)
    chatSaveRequested: (state) => ({ ...original(state)! }),
    // Already merged with the saved rooms
    roomsLoaded(state, action: PayloadAction<ChatRoom[]>) {
      state.rooms = action.payload;
    },
    // A message streamed in (new or edited), or the server echo of one sent from here (`pending: false`).
    // `isViewing`: the room is open on screen, so nothing in it is unread.
    messageReceived(state, action: PayloadAction<{ message: ChatMessage; isOwn: boolean; isViewing: boolean }>) {
      const { message, isOwn, isViewing } = action.payload;

      // The server has it: no longer waiting to be sent, even if its room isn't listed any more (it would otherwise
      // be sent again at every login)
      const uploadIds = uploadIdsOf([message]);

      if (message.pending === false) {
        state.outbox = state.outbox.filter((item) => item._id !== message._id && !isPostedUpload(item, uploadIds));
      }

      const room = findRoom(state, message.rid);

      if (!room) {
        return;
      }

      const existing = room.messages.find((item) => item._id === message._id);
      const isNew = !existing && !message.isEdited;
      const placeholderIndex = room.messages.findIndex((item) => isPostedUpload(item, uploadIds));

      if (existing) {
        Object.assign(existing, { text: message.text, pending: message.pending, isEdited: message.isEdited });
        if (message.file) {
          existing.file = message.file;
        }

        if (placeholderIndex !== -1) {
          room.messages.splice(placeholderIndex, 1);
        }
      } else if (placeholderIndex !== -1) {
        // Takes the queued attachment's place, so the list doesn't show it twice or jump
        room.messages[placeholderIndex] = message;
      } else {
        room.messages.unshift(message);
      }

      if (isViewing) {
        room.unreads = 0;
      } else if (isNew && !isOwn) {
        room.unreads += 1;
      }

      // An edit of an older message (a past call's status) doesn't replace the preview
      if (isNew || room.lastMessage?._id === message._id) {
        room.lastMessage = existing ?? message;
      }

      // The preview was the queued attachment just replaced
      if (room.lastMessage && isPostedUpload(room.lastMessage, uploadIds)) {
        room.lastMessage = room.messages[0] ?? null;
      }
    },
    messageQueued(state, action: PayloadAction<ChatMessage>) {
      const message = action.payload;

      state.outbox.push(message);

      const room = findRoom(state, message.rid);

      if (room) {
        room.messages.unshift(message);
        room.lastMessage = message;
      }
    },
    attachmentStored(state, action: PayloadAction<{ rid: string; _id: string; uploadId: string | undefined }>) {
      const { rid, _id, uploadId } = action.payload;
      const copies = [
        state.outbox.find((item) => item._id === _id),
        findRoom(state, rid)?.messages.find((item) => item._id === _id),
      ];

      copies.forEach((item) => {
        if (item?.localFile) {
          item.localFile.uploadId = uploadId;
        }
      });
    },
    // The server copy arrives as a new message with its own id, so the placeholder goes. Also used for an
    // attachment whose file is gone: removed rather than blocking the outbox.
    attachmentUploaded(state, action: PayloadAction<{ rid: string; _id: string }>) {
      const { rid, _id } = action.payload;

      state.outbox = state.outbox.filter((item) => item._id !== _id);

      const room = findRoom(state, rid);

      if (room) {
        room.messages = room.messages.filter((item) => item._id !== _id);
        if (room.lastMessage?._id === _id) {
          room.lastMessage = room.messages[0] ?? null;
        }
      }
    },
    // The newest page of a room's history. It's a snapshot that may predate messages streamed in while it loaded
    // (`liveIds`) and doesn't have the ones still on their way (pending): those stay on top.
    historyLoaded(
      state,
      action: PayloadAction<{ rid: string; messages: ChatMessage[]; liveIds: string[]; hasMore: boolean }>,
    ) {
      const { rid, liveIds, hasMore } = action.payload;
      const room = findRoom(state, rid);

      if (!room) {
        return;
      }

      const serverIds = new Set(action.payload.messages.map((item) => item._id));
      const uploadIds = uploadIdsOf(action.payload.messages);
      const live = new Set(liveIds);
      const local = room.messages;
      const localById = new Map(local.map((item) => [item._id, item]));
      const kept = local.filter(
        (item) => !serverIds.has(item._id) && !isPostedUpload(item, uploadIds) && (item.pending || live.has(item._id)),
      );
      // A message edited while loading (a call's status) may still have its old text in the snapshot
      const page = action.payload.messages.map((item) =>
        live.has(item._id) ? (localById.get(item._id) ?? item) : item,
      );

      // Older saved messages stay (offline reading, earlier pages already loaded) only when they continue this page,
      // i.e. its oldest message is among them; otherwise there may be a gap that "load earlier" would never fill
      let older: ChatMessage[] = [];

      if (hasMore && page.length) {
        const oldestIndex = local.findIndex((item) => item._id === page[page.length - 1]._id);

        if (oldestIndex !== -1) {
          older = local.slice(oldestIndex + 1).filter((item) => !serverIds.has(item._id));
        }
      }

      room.messages = [...kept, ...page, ...older];
      room.hasMoreHistory = hasMore;
      // Queued texts already in the server's history were sent, even if their echo was missed
      state.outbox = state.outbox.filter((item) => !serverIds.has(item._id) && !isPostedUpload(item, uploadIds));
    },
    olderHistoryLoaded(state, action: PayloadAction<{ rid: string; messages: ChatMessage[]; hasMore: boolean }>) {
      const room = findRoom(state, action.payload.rid);

      if (!room) {
        return;
      }

      const existingIds = new Set(room.messages.map((item) => item._id));

      room.messages.push(...action.payload.messages.filter((item) => !existingIds.has(item._id)));
      room.hasMoreHistory = action.payload.hasMore;
    },
    roomRead(state, action: PayloadAction<string>) {
      const room = findRoom(state, action.payload);

      if (room) {
        room.unreads = 0;
      }
    },
    presenceChanged(state, action: PayloadAction<{ userId: string; status: ChatUserStatus }>) {
      state.rooms.forEach((room) => {
        if (room.contact._id === action.payload.userId) {
          room.contact.status = action.payload.status;
        }
      });
    },
  },
  // The device has a single chat user, the saved profile's, so everything saved here is the deleted account's
  extraReducers: (builder) => {
    builder.addCase(accountDeleted, () => initialState);
  },
  selectors: {
    selectChatOwnerId: (state) => state.ownerId,
    selectChatRooms: (state) => state.rooms,
    selectChatOutbox: (state) => state.outbox,
    selectUnreadChatCount: (state) => state.rooms.reduce((total, room) => total + room.unreads, 0),
  },
});

export const {
  chatSaveRequested,
  chatOwnerChanged,
  roomsLoaded,
  messageReceived,
  messageQueued,
  attachmentStored,
  attachmentUploaded,
  historyLoaded,
  olderHistoryLoaded,
  roomRead,
  presenceChanged,
} = chatSlice.actions;
export const { selectChatOwnerId, selectChatRooms, selectChatOutbox, selectUnreadChatCount } = chatSlice.selectors;

export const selectChatRoom = (state: { chat: ChatState }, rid: string | undefined) =>
  rid ? findRoom(state.chat, rid) : undefined;
