import { chatContactGroup, toChatMessage } from '@/chat/rocketchat-api';
import type { LegacyState } from '@/migration/legacy-data';
import type { RootState } from '@/store';
import type { LegacyRestoredState } from '@/store/legacy-restore';
import type { ChatFileKind, ChatMessage, ChatRoom, ChatUserStatus, RocketChatMessage } from '@/types/chat';

// Legacy chat message (react-native-gifted-chat's shape, dates as ISO strings). Attachments had their full signed
// URL in `image` / `video`; queued ones the picked file in `attachment`.
type LegacyMessage = {
  _id?: string;
  rid?: string;
  text?: string;
  image?: string;
  video?: string;
  createdAt?: string | number;
  user?: { _id?: string };
  pending?: boolean;
  isEdited?: boolean;
  attachment?: { caption?: string; file?: { uri?: string; type?: string; name?: string } };
};

type LegacyRoom = {
  rid?: string;
  name?: string;
  professionId?: number | null;
  unreads?: number;
  u?: { _id?: string; username?: string; status?: string };
  messages?: LegacyMessage[];
  // A REST message (`im.history`), or a local message once one was sent or streamed in
  lastMessage?: Record<string, unknown>;
  hasMoreHistory?: boolean;
};

const STATUSES: ChatUserStatus[] = ['online', 'offline', 'away', 'busy'];

// A server attachment's path from its signed URL: `https://chat…/file-upload/…?rc_uid=…` → `/file-upload/…`
const serverPath = (url: string) => {
  const match = url.match(/^https?:\/\/[^/]+(\/[^?]*)/i);

  if (!match) {
    return undefined;
  }

  try {
    return decodeURI(match[1]);
  } catch {
    return match[1];
  }
};

// iOS uploads had `file://` stripped
const fileUri = (uri: string) => (uri.startsWith('/') ? `file://${uri}` : uri);

function mapMessage(message: LegacyMessage, rid: string): ChatMessage | null {
  if (!message?._id) {
    return null;
  }

  const time = new Date(message.createdAt ?? 0).getTime();
  const mapped: ChatMessage = {
    _id: message._id,
    rid: message.rid ?? rid,
    text: message.text ?? '',
    createdAt: Number.isNaN(time) ? 0 : time,
    userId: message.user?._id ?? '',
    pending: !!message.pending,
    isEdited: !!message.isEdited,
  };

  const kind: ChatFileKind | undefined = message.video ? 'video' : message.image ? 'image' : undefined;
  const url = message.video || message.image;

  if (kind && url) {
    const path = serverPath(url);
    const file = message.attachment?.file;

    if (path) {
      mapped.file = { kind, path };
    } else if (file?.uri) {
      mapped.localFile = {
        kind,
        uri: fileUri(file.uri),
        mimeType: file.type ?? (kind === 'video' ? 'video/mp4' : 'image/jpeg'),
        name: file.name ?? file.uri.replace(/^.*[\\/]/, ''),
        caption: message.attachment?.caption ?? '',
      };
    }
  }

  return mapped;
}

function mapLastMessage(message: Record<string, unknown> | undefined, rid: string): ChatMessage | null {
  if (!message || !message._id) {
    return null;
  }

  // A REST message has its sender in `u`
  if (message.u) {
    try {
      return toChatMessage(message as unknown as RocketChatMessage);
    } catch {
      return null;
    }
  }

  return mapMessage(message as LegacyMessage, rid);
}

function mapRoom(room: LegacyRoom): ChatRoom | null {
  const { rid, u } = room;

  if (!rid || !u?._id || !u.username) {
    return null;
  }

  return {
    rid,
    name: room.name ?? '',
    professionId: room.professionId ?? null,
    group: chatContactGroup(u.username),
    unreads: room.unreads ?? 0,
    contact: {
      _id: u._id,
      username: u.username,
      status: STATUSES.includes(u.status as ChatUserStatus) ? (u.status as ChatUserStatus) : 'offline',
    },
    messages: (room.messages ?? []).map((message) => mapMessage(message, rid)).filter((item) => item !== null),
    lastMessage: mapLastMessage(room.lastMessage, rid),
    hasMoreHistory: room.hasMoreHistory,
  };
}

type CurrentChat = Pick<RootState['chat'], 'ownerId' | 'rooms' | 'outbox'>;

// Step 2: the old `rocketchat` slice's saved rooms (read offline) and the messages queued offline, with the chat
// user they belong to. The rest of that slice (login, calls) is per session.
// `current` is the chat already in this app: an install that ran step 1 in an earlier build may have newer rooms
// and messages of its own queued. Replacing them would lose those, so the old data only fills in what's missing.
export function mapLegacyChat(state: LegacyState, current: CurrentChat): LegacyRestoredState {
  const legacy = mapLegacyChatState(state);

  if (!legacy) {
    return {};
  }

  if (!current.rooms.length && !current.outbox.length) {
    return { chat: legacy };
  }

  // Another chat user's: the first of them to sign in would clear the other's anyway; the current one is newer
  if (current.ownerId != null && legacy.ownerId != null && current.ownerId !== legacy.ownerId) {
    return {};
  }

  const roomIds = new Set(current.rooms.map((room) => room.rid));
  const outboxIds = new Set(current.outbox.map((message) => message._id));

  return {
    chat: {
      ownerId: current.ownerId ?? legacy.ownerId,
      // An old room that's no longer the user's goes at the next room load, which replaces the list
      rooms: [...current.rooms, ...legacy.rooms.filter((room) => !roomIds.has(room.rid))],
      // The old app's were queued first, so they go first
      outbox: [...legacy.outbox.filter((message) => !outboxIds.has(message._id)), ...current.outbox],
    },
  };
}

function mapLegacyChatState(state: LegacyState): CurrentChat | null {
  const chat = state.rocketchat as
    { chatRooms?: LegacyRoom[]; offlineMessages?: LegacyMessage[]; chatOwnerId?: string } | undefined;

  if (!chat) {
    return null;
  }

  const rooms = Array.isArray(chat.chatRooms) ? chat.chatRooms.map(mapRoom).filter((room) => room !== null) : [];
  const outbox = Array.isArray(chat.offlineMessages)
    ? chat.offlineMessages
        .map((message) => mapMessage(message, message.rid ?? ''))
        .filter((message) => message !== null && !!message.rid)
        .map((message) => ({ ...message!, pending: true }))
    : [];

  if (!rooms.length && !outbox.length) {
    return null;
  }

  // Without an owner the data is adopted by the first chat user who signs in (`chatOwnerChanged`)
  return { ownerId: chat.chatOwnerId ?? null, rooms, outbox };
}
