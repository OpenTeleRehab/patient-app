import { File as FileSystemFile, UploadType } from 'expo-file-system';

import type { RootState } from '@/store';
import type { ChatContactGroup, ChatFileKind, ChatUserStatus, RocketChatMessage } from '@/types/chat';

export type ChatAuth = { userId: string; token: string };

export function selectChatUrls(state: RootState) {
  return {
    apiUrl: state.phone.chatApiUrl || process.env.EXPO_PUBLIC_CHAT_API_BASE_URL,
    websocketUrl: state.phone.chatWebsocketUrl || process.env.EXPO_PUBLIC_CHAT_WEBSOCKET_URL,
  };
}

// `network`: the server wasn't reached; otherwise it answered with an error
export type ChatResult<T> = { ok: true; data: T } | { ok: false; network: boolean; status?: number; error?: string };

const TIMEOUT = 20_000;

export const MAX_UPLOAD_SIZE_MB = 32;

// Uploads get longer: a 32 MB video on a mobile connection takes minutes, and cutting it off would look like being
// offline, so it would be retried (and cut off) forever
const UPLOAD_TIMEOUT = 5 * 60_000;

async function request<T>(
  baseUrl: string | undefined,
  path: string,
  {
    auth,
    method = 'GET',
    body,
    requireJson = false,
  }: { auth?: ChatAuth; method?: string; body?: object; requireJson?: boolean } = {},
): Promise<ChatResult<T>> {
  if (!baseUrl) {
    return { ok: false, network: false };
  }

  try {
    const response = await fetch(`${baseUrl}/api/v1${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body && { 'Content-Type': 'application/json' }),
        ...(auth && { 'X-User-Id': auth.userId, 'X-Auth-Token': auth.token }),
      },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT),
    });
    const parsed: unknown = await response.json().catch(() => undefined);

    // Not from the chat server, which always answers JSON (a captive portal's or proxy's page): as unreachable, so
    // what's queued is kept rather than dropped as refused
    if (requireJson && (typeof parsed !== 'object' || parsed === null)) {
      return { ok: false, network: true, error: `Unexpected response (${response.status})` };
    }

    const json = (parsed ?? {}) as T & {
      success?: boolean;
      status?: string;
      error?: string;
      message?: string;
    };

    // REST methods answer `success`, `/login` answers `status: 'success'`
    if (!response.ok || json.success === false || json.status === 'error') {
      return { ok: false, network: false, status: response.status, error: json.error ?? json.message };
    }

    return { ok: true, data: json };
  } catch (error) {
    return { ok: false, network: true, error: error instanceof Error ? error.message : String(error) };
  }
}

// `password` is the profile's `chat_password`, already a SHA-256 digest
export const chatLogin = (baseUrl: string | undefined, username: string, password: string) =>
  request<{ data: { userId: string; authToken: string } }>(baseUrl, '/login', {
    method: 'POST',
    body: { user: username, password: { digest: password, algorithm: 'sha-256' } },
  });

export type ChatSubscription = { rid: string; t: string; name?: string; unread?: number };

export const getSubscriptions = async (baseUrl: string | undefined, auth: ChatAuth) => {
  const result = await request<{ update?: ChatSubscription[] }>(baseUrl, '/subscriptions.get', { auth });

  return result.ok ? { ...result, data: result.data.update ?? [] } : result;
};

export const getUserPresence = async (baseUrl: string | undefined, auth: ChatAuth, username: string) => {
  const result = await request<{ presence?: ChatUserStatus }>(
    baseUrl,
    `/users.getPresence?username=${encodeURIComponent(username)}`,
    { auth },
  );

  return result.ok ? result.data.presence : undefined;
};

// The room's newest message; null when it has none, undefined when the request failed
export const getLastMessage = async (baseUrl: string | undefined, auth: ChatAuth, rid: string) => {
  const result = await request<{ messages?: RocketChatMessage[] }>(baseUrl, `/im.history?roomId=${rid}&count=1`, {
    auth,
  });

  return result.ok ? (result.data.messages?.[0] ?? null) : undefined;
};

// One message by id, e.g. a call's start message, whose text is the call's status
export const getMessage = async (baseUrl: string | undefined, auth: ChatAuth, msgId: string) => {
  const result = await request<{ message?: RocketChatMessage }>(
    baseUrl,
    `/chat.getMessage?msgId=${encodeURIComponent(msgId)}`,
    { auth },
  );

  return result.ok ? { ...result, data: result.data.message } : result;
};

// The server keeps its own unread count: clearing only ours brings the badge back on the next room reload
export const markRoomRead = (baseUrl: string | undefined, auth: ChatAuth, rid: string) =>
  request(baseUrl, '/subscriptions.read', { auth, method: 'POST', body: { rid } });

// REST counterpart of the socket's `updateMessage`, for when there's no logged-in socket (a call declined from the
// system call screen while the app is in the background)
export const updateMessageText = (
  baseUrl: string | undefined,
  auth: ChatAuth,
  rid: string,
  msgId: string,
  text: string,
) => request(baseUrl, '/chat.update', { auth, method: 'POST', body: { roomId: rid, msgId, text } });

// Sending an attachment takes two steps (`rooms.upload` was removed in Rocket.Chat 8): `rooms.media` stores the file
// as a temporary upload (`uploadMedia`), then `rooms.mediaConfirm` posts it with its caption (`confirmUpload`).
// Rocket.Chat gives the posted message its own id, so the server copy arrives as a new message. An upload that's
// never confirmed is deleted by the server after 24 h.
// Uploaded with expo-file-system, not fetch: since SDK 58 fetch is Expo's, whose FormData rejects React Native's
// `{ uri, type, name }` file parts. The multipart file name is the file's own name on disk.
export async function uploadMedia(
  baseUrl: string | undefined,
  auth: ChatAuth,
  rid: string,
  file: { uri: string; mimeType: string },
): Promise<ChatResult<string>> {
  if (!baseUrl) {
    return { ok: false, network: false };
  }

  try {
    const result = await new FileSystemFile(file.uri).upload(`${baseUrl}/api/v1/rooms.media/${rid}`, {
      httpMethod: 'POST',
      uploadType: UploadType.MULTIPART,
      fieldName: 'file',
      mimeType: file.mimeType,
      headers: { Accept: 'application/json', 'X-User-Id': auth.userId, 'X-Auth-Token': auth.token },
      // Only while the app runs: the result is needed to take the message out of the outbox
      sessionType: 'foreground',
      signal: AbortSignal.timeout(UPLOAD_TIMEOUT),
    });
    let json: { success?: boolean; error?: string; message?: string; file?: { _id?: string } } | null;

    try {
      json = JSON.parse(result.body);
    } catch {
      json = null;
    }

    // Not from the chat server, which always answers JSON (a captive portal's or proxy's page): as unreachable, so
    // the attachment stays queued. Judged by its status, a portal's 403 dropped it for good. Except 413: a proxy
    // in front of the chat refuses a file over its own limit with an HTML page, and sending it again won't help.
    if (typeof json !== 'object' || json === null) {
      return result.status === 413
        ? { ok: false, network: false, status: 413 }
        : { ok: false, network: true, error: `Unexpected response (${result.status})` };
    }

    if (result.status < 200 || result.status >= 300 || json.success === false || !json.file?._id) {
      return { ok: false, network: false, status: result.status, error: json.error ?? json.message };
    }

    return { ok: true, data: json.file._id };
  } catch (error) {
    return { ok: false, network: true, error: error instanceof Error ? error.message : String(error) };
  }
}

// The reply carries the posted message
export const confirmUpload = (
  baseUrl: string | undefined,
  auth: ChatAuth,
  rid: string,
  uploadId: string,
  caption: string,
) =>
  request<{ message?: RocketChatMessage }>(baseUrl, `/rooms.mediaConfirm/${rid}/${uploadId}`, {
    auth,
    method: 'POST',
    body: { description: caption },
    requireJson: true,
  });

const POSTED_UPLOAD_SEARCH_SIZE = 50;

// The message that posted an upload, looked for among the room's newest ones; `data: null` when it isn't there. For
// a confirm whose reply was lost: the server may have posted the file all the same.
export const findUploadedMessage = async (
  baseUrl: string | undefined,
  auth: ChatAuth,
  rid: string,
  uploadId: string,
) => {
  const result = await request<{ messages?: RocketChatMessage[] }>(
    baseUrl,
    `/im.history?roomId=${rid}&count=${POSTED_UPLOAD_SEARCH_SIZE}`,
    { auth, requireJson: true },
  );

  return result.ok
    ? { ...result, data: result.data.messages?.find((message) => message.file?._id === uploadId) ?? null }
    : result;
};

// An attachment's URL, without credentials: the chat login goes in headers (`chatAuthHeaders`), never in the URL,
// where it would end up in proxy logs and caches
export const chatFileUrl = (baseUrl: string | undefined, path: string) =>
  baseUrl ? encodeURI(`${baseUrl}${path}`) : undefined;

export const chatAuthHeaders = (auth: ChatAuth | null): Record<string, string> | undefined =>
  auth ? { 'X-User-Id': auth.userId, 'X-Auth-Token': auth.token } : undefined;

export const chatContactGroup = (username: string): ChatContactGroup =>
  username.startsWith('PHC') ? 'phc_workers' : username.startsWith('T') ? 'therapists' : 'patients';

// Date fields come as `{ $date: ms }` over the socket and ISO strings over REST
const toTime = (value: RocketChatMessage['ts']) => {
  const time = new Date(typeof value === 'object' && value ? value.$date : (value ?? 0)).getTime();

  return Number.isNaN(time) ? 0 : time;
};

const fileOf = (message: RocketChatMessage): { kind: ChatFileKind; path: string } | undefined => {
  const type = message.file?.type ?? '';
  const attachment = message.attachments?.[0];

  // Rocket.Chat 8 posts a picture it can't process (AVIF) as a plain file, with only title_link, so it would show
  // nothing; expo-image decodes it all the same
  const imagePath = attachment?.image_url ?? attachment?.title_link;
  const videoPath = attachment?.video_url ?? attachment?.title_link;

  if (type.startsWith('image/') && imagePath) {
    return { kind: 'image', path: imagePath };
  }

  if (type.startsWith('video/') && videoPath) {
    return { kind: 'video', path: videoPath };
  }

  // iOS uploads from earlier app versions were sent as octet-stream; they're videos
  if (type === 'application/octet-stream' && attachment?.title_link) {
    return { kind: 'video', path: attachment.title_link };
  }

  return undefined;
};

export function toChatMessage(message: RocketChatMessage) {
  const file = fileOf(message);

  return {
    _id: message._id,
    rid: message.rid,
    // An attachment's caption: Rocket.Chat 8 saves an image's as image_alt, and any other file's as description
    text:
      (message.file ? message.attachments?.[0]?.description || message.attachments?.[0]?.image_alt : message.msg) || '',
    // ts is when it was sent; _updatedAt moves with every edit (each call status change)
    createdAt: toTime(message.ts ?? message._updatedAt),
    userId: message.u._id,
    ...(file && { file: { ...file, ...(message.file?._id && { uploadId: message.file._id }) } }),
    pending: false,
    isEdited: !!message.editedAt,
  };
}
