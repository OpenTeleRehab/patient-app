// The `user-status` stream sends these as 0–3
export type ChatUserStatus = 'online' | 'offline' | 'away' | 'busy';

export const CHAT_USER_STATUSES: ChatUserStatus[] = ['offline', 'online', 'away', 'busy'];

// From the contact's username: T… therapists, PHC… health workers, others patients. Also the listing order.
export type ChatContactGroup = 'patients' | 'therapists' | 'phc_workers';

export const CHAT_CONTACT_GROUPS: ChatContactGroup[] = ['patients', 'therapists', 'phc_workers'];

// Call events are chat messages whose text is one of these codes (translated when shown)
export const CALL_STATUS = {
  AUDIO_STARTED: 'jitsi_call_audio_started',
  AUDIO_MISSED: 'jitsi_call_audio_missed',
  AUDIO_ENDED: 'jitsi_call_audio_ended',
  VIDEO_STARTED: 'jitsi_call_video_started',
  VIDEO_MISSED: 'jitsi_call_video_missed',
  VIDEO_ENDED: 'jitsi_call_video_ended',
  ACCEPTED: 'jitsi_call_accepted',
  BUSY: 'jitsi_call_busy',
} as const;

export type CallStatus = (typeof CALL_STATUS)[keyof typeof CALL_STATUS];

export const isCallStart = (text: string) => text === CALL_STATUS.AUDIO_STARTED || text === CALL_STATUS.VIDEO_STARTED;

export const missedCallStatus = (isVideo: boolean) => (isVideo ? CALL_STATUS.VIDEO_MISSED : CALL_STATUS.AUDIO_MISSED);
export const isMissedCall = (text: string) => text === CALL_STATUS.AUDIO_MISSED || text === CALL_STATUS.VIDEO_MISSED;
export const endedCallStatus = (isVideo: boolean) => (isVideo ? CALL_STATUS.VIDEO_ENDED : CALL_STATUS.AUDIO_ENDED);
export const isEndedCall = (text: string) => text === CALL_STATUS.AUDIO_ENDED || text === CALL_STATUS.VIDEO_ENDED;
export const isCallStatus = (text: string) => (Object.values(CALL_STATUS) as string[]).includes(text);

export type ChatFileKind = 'image' | 'video';

export type ChatMessage = {
  // Messages sent from here get their id on the device, so a resend can't duplicate
  _id: string;
  rid: string;
  text: string;
  // ms
  createdAt: number;
  userId: string;
  // Relative to the chat server URL. The URL is built when shown and the login sent as headers, so no token is
  // saved with the message or put in a URL.
  // `uploadId`: the server's id of the stored file, which tells which queued attachment this message posted
  file?: { kind: ChatFileKind; path: string; uploadId?: string };
  // Copy in `chat-outbox/`: picked files live in a cache the system may clear
  // `uploadId`: the server already stores the file (its upload id), and only posting it is left. A lost reply to
  // that step must not upload and post it a second time.
  localFile?: { kind: ChatFileKind; uri: string; mimeType: string; name: string; caption: string; uploadId?: string };
  pending?: boolean;
  isEdited?: boolean;
};

export type ChatRoom = {
  rid: string;
  name: string;
  professionId?: number | null;
  group: ChatContactGroup;
  unreads: number;
  contact: { _id: string; username: string; status: ChatUserStatus };
  // Newest first
  messages: ChatMessage[];
  lastMessage: ChatMessage | null;
  hasMoreHistory?: boolean;
};

// Dates are `{ $date: ms }` from the socket, ISO strings from REST
export type RocketChatMessage = {
  _id: string;
  rid: string;
  msg?: string;
  ts?: { $date: number } | string;
  _updatedAt?: { $date: number } | string;
  editedAt?: unknown;
  editedBy?: { _id: string; username?: string };
  // `name` is the user's display name on the chat server ("Last First", as rooms are named); `username` their identity
  u: { _id: string; username?: string; name?: string };
  file?: { _id?: string; type?: string; name?: string };
  attachments?: {
    description?: string;
    image_alt?: string;
    image_url?: string;
    video_url?: string;
    title_link?: string;
  }[];
};

export type ChatContact = {
  id: number;
  identity: string;
  first_name: string;
  last_name: string;
  profession_id?: number | null;
  chat_user_id?: string | null;
};
