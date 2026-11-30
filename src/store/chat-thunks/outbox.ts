import { getRandomValues } from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';

import { chatSocket } from '@/chat/chat-socket';
import {
  type ChatAuth,
  confirmUpload,
  findUploadedMessage,
  MAX_UPLOAD_SIZE_MB,
  selectChatUrls,
  uploadMedia,
} from '@/chat/rocketchat-api';
import { isPermanentRefusalStatus } from '@/errors/api-error-message';
import { reportError } from '@/errors/report-error';
import i18n from '@/i18n';
import { chatApi } from '@/store/api/chat-api';
import { selectChatAuth } from '@/store/chat-connection-slice';
import {
  attachmentStored,
  attachmentUploaded,
  messageQueued,
  selectChatOutbox,
  selectChatOwnerId,
  selectChatRoom,
} from '@/store/chat-slice';
import { chatMessageReceived, loadChatHistory } from '@/store/chat-thunks/rooms';
import { createAppAsyncThunk } from '@/store/thunk';
import { selectProfile } from '@/store/user-slice';
import { toast } from '@/toast';
import type { ChatFileKind, ChatMessage, ChatRoom, RocketChatMessage } from '@/types/chat';
import { attachmentFailureAction, CHAT_OUTBOX_FOLDER, rebaseOutboxUri } from '@/utils/chat-outbox';
import { pushSenderName } from '@/utils/push-sender';

const ID_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

// A Meteor-style id (17 characters), given to a message before it's sent so its server copy can be matched
export function newChatMessageId() {
  return Array.from(getRandomValues(new Uint8Array(17)), (byte) => ID_CHARS[byte % ID_CHARS.length]).join('');
}

// The recipient gets a push for messages sent from here when they're a patient or health worker (identity P… or
// PHC…): the app isn't connected to the chat while closed
export const notifyRecipient = createAppAsyncThunk(
  'chat/notifyRecipient',
  async ({ message, room }: { message: ChatMessage; room: ChatRoom }, { dispatch, getState }) => {
    const profile = selectProfile(getState());

    if (!profile || !room.contact.username.startsWith('P')) {
      return;
    }

    const isAttachment = !!message.localFile && !message.text;

    await dispatch(
      chatApi.endpoints.sendChatPushNotification.initiate({
        _id: message._id,
        rid: message.rid,
        identity: room.contact.username,
        title: pushSenderName(profile),
        body: isAttachment ? 'chat_attachment.title' : message.text,
        translatable: isAttachment,
      }),
    );
  },
);

// Rooms with a text the server refused during a flush: checked once afterwards
const refusedRooms = new Set<string>();

let isFlushing = false;
let flushAgain = false;
let hasSweptOutboxFiles = false;

// An attachment kept after a failure while the chat is up (a server fault, an upload cut off) would otherwise wait
// for the next chat login or the next message sent: it's tried again after 30 s, then twice as long each time, up
// to 5 minutes
const FIRST_RETRY_DELAY = 30_000;
const MAX_RETRY_DELAY = 5 * 60_000;
let retryTimer: ReturnType<typeof setTimeout> | undefined;
let retryDelay = FIRST_RETRY_DELAY;

type AttachmentResult =
  | { ok: true; saved?: RocketChatMessage }
  | { ok: false; missing: true }
  | { ok: false; missing?: false; network: boolean; status?: number };

// Stores the file on the server, then posts it. `onStored` gets the upload's id as soon as the file is stored (and
// undefined when a stored one turns out to be gone): if the reply to posting it is lost, the next try looks for the
// posted message, or posts the stored file, instead of uploading and posting it a second time.
async function sendAttachment(
  apiUrl: string | undefined,
  auth: ChatAuth,
  message: ChatMessage & { localFile: NonNullable<ChatMessage['localFile']> },
  onStored: (uploadId: string | undefined) => void,
): Promise<AttachmentResult> {
  const { rid, localFile } = message;

  if (localFile.uploadId) {
    const posted = await findUploadedMessage(apiUrl, auth, rid, localFile.uploadId);

    if (!posted.ok) {
      return posted;
    }

    if (posted.data) {
      return { ok: true, saved: posted.data };
    }

    const confirmed = await confirmUpload(apiUrl, auth, rid, localFile.uploadId, localFile.caption);

    if (confirmed.ok) {
      return { ok: true, saved: confirmed.data.message };
    }

    if (confirmed.network || !isPermanentRefusalStatus(confirmed.status)) {
      return confirmed;
    }

    // The stored file is gone (the server deletes an unconfirmed one after 24 h): uploaded again
    onStored(undefined);
  }

  const uri = outboxFileUri(localFile.uri);

  if (!outboxFileExists(uri)) {
    return { ok: false, missing: true };
  }

  const stored = await uploadMedia(apiUrl, auth, rid, { uri, mimeType: localFile.mimeType });

  if (!stored.ok) {
    return stored;
  }

  onStored(stored.data);

  const confirmed = await confirmUpload(apiUrl, auth, rid, stored.data, localFile.caption);

  return confirmed.ok ? { ok: true, saved: confirmed.data.message } : confirmed;
}

// Sends the outbox, oldest first, once the chat is logged in: texts over the socket (they leave the outbox when
// the server copy arrives), attachments by upload. Stops at the first unreachable upload; what's left goes on the
// next call (each chat login, and each new message).
export const flushChatOutbox = createAppAsyncThunk('chat/flushOutbox', async (_: void, { dispatch, getState }) => {
  if (isFlushing) {
    flushAgain = true;
    return;
  }

  isFlushing = true;

  let hasKeptAttachment = false;

  try {
    if (!hasSweptOutboxFiles) {
      hasSweptOutboxFiles = true;
      sweepOutboxFiles(selectChatOutbox(getState()));
    }

    // An upload can take minutes, and another account may sign in meanwhile (which empties the outbox): what's left
    // of this run's list was written by the previous account and must not go out under the new login
    const ownerId = selectChatOwnerId(getState());
    const isSameOwner = () => selectChatOwnerId(getState()) === ownerId;

    do {
      flushAgain = false;
      for (const message of selectChatOutbox(getState())) {
        const auth = selectChatAuth(getState());
        const room = selectChatRoom(getState(), message.rid);

        if (!chatSocket.isReady || !auth || !isSameOwner()) {
          return;
        }

        // Confirmed or removed since this run's list was read
        if (!selectChatOutbox(getState()).some((item) => item._id === message._id)) {
          continue;
        }

        const { localFile } = message;

        if (localFile) {
          const done = { rid: message.rid, _id: message._id };
          const fileUri = outboxFileUri(localFile.uri);
          const result = await sendAttachment(
            selectChatUrls(getState()).apiUrl,
            auth,
            { ...message, localFile },
            (uploadId) => {
              if (isSameOwner()) {
                dispatch(attachmentStored({ ...done, uploadId }));
              }
            },
          );

          if (!isSameOwner()) {
            return;
          }

          if (result.ok) {
            dispatch(attachmentUploaded(done));
            deleteOutboxFile(fileUri);

            // The reply is the posted message: it shows at once, even if the stream's echo is missed
            if (result.saved?._id) {
              dispatch(chatMessageReceived(result.saved));
            }

            // The push names the posted message, whose id the server chose, not the placeholder's
            if (room) {
              dispatch(notifyRecipient({ message: { ...message, _id: result.saved?._id ?? message._id }, room }));
            }

            continue;
          }

          // Its file is gone (e.g. a migrated message whose cached copy was cleared): it can't be sent, and trying
          // would look like a lost connection and hold up everything after it
          if (result.missing) {
            reportError(new Error('Queued chat attachment file is missing'), { source: 'chat-outbox', uri: fileUri });
            dispatch(attachmentUploaded(done));
            toast.error(i18n.t('chat_attachment.upload_failed'));
            continue;
          }

          const action = attachmentFailureAction(result, chatSocket.isReady, isPermanentRefusalStatus);

          if (action === 'stop') {
            return;
          }

          // It leaves the outbox (and the chat), and the user is told
          if (action === 'drop') {
            dispatch(attachmentUploaded(done));
            deleteOutboxFile(fileUri);
            toast.error(
              result.status === 413
                ? i18n.t('common.error_message_invalid_file_size', { size: MAX_UPLOAD_SIZE_MB })
                : i18n.t('chat_attachment.upload_failed'),
            );
          } else {
            hasKeptAttachment = true;
          }

          continue;
        }

        try {
          const saved = (await chatSocket.sendMessage({ _id: message._id, rid: message.rid, msg: message.text })) as
            RocketChatMessage | undefined;

          if (!isSameOwner()) {
            return;
          }

          // The reply is the saved message: it confirms this one even if the stream's echo is missed
          if (saved?._id) {
            dispatch(chatMessageReceived(saved));
          }

          if (room) {
            dispatch(notifyRecipient({ message, room }));
          }
        } catch {
          // Connection lost: sent again on the next login
          if (!chatSocket.isReady) {
            return;
          }

          // Refused, most likely because the server already has it (an earlier send whose reply was lost): its room's
          // newest messages show whether it's there, and clear it from the outbox if so
          refusedRooms.add(message.rid);
        }
      }
    } while (flushAgain);
  } finally {
    isFlushing = false;
    clearTimeout(retryTimer);
    retryTimer = undefined;

    // Without a chat login there's nothing to retry: the next login sends the outbox
    if (hasKeptAttachment && chatSocket.isReady) {
      retryTimer = setTimeout(() => dispatch(flushChatOutbox()), retryDelay);
      retryDelay = Math.min(retryDelay * 2, MAX_RETRY_DELAY);
    } else {
      retryDelay = FIRST_RETRY_DELAY;
    }

    refusedRooms.forEach((rid) => dispatch(loadChatHistory(rid)));
    refusedRooms.clear();
  }
});

export const sendChatText = createAppAsyncThunk(
  'chat/sendText',
  async ({ rid, text }: { rid: string; text: string }, { dispatch, getState }) => {
    const state = getState();

    dispatch(
      messageQueued({
        _id: newChatMessageId(),
        rid,
        text,
        createdAt: Date.now(),
        userId: selectChatAuth(state)?.userId ?? selectProfile(state)?.chat_user_id ?? '',
        pending: true,
      }),
    );

    dispatch(flushChatOutbox());
  },
);

// Picked files may be in a cache the system clears; a queued attachment keeps its own copy until it's uploaded
const outboxDirectory = () => new Directory(Paths.document, CHAT_OUTBOX_FOLDER);

// Where a queued attachment's file is now: use it instead of the saved `localFile.uri`
export const outboxFileUri = (uri: string) => rebaseOutboxUri(uri, outboxDirectory().uri);

// `copy` is asynchronous (SDK 58): the copy has to be finished before it's queued, or the upload (and the check that
// the file is still there) runs before it exists. If copying fails, the picked file itself is queued.
// Each in a folder of its own (`chat-outbox/<message id>/<name>`), so the file keeps its name: the upload sends it as
// the attachment's file name
async function keepForOutbox(uri: string, id: string, name: string) {
  try {
    const directory = new Directory(outboxDirectory(), id);

    if (!directory.exists) {
      directory.create({ intermediates: true });
    }

    const copy = new File(directory, name);

    await new File(uri).copy(copy);
    return copy.exists ? copy.uri : uri;
  } catch {
    return uri;
  }
}

// Being copied: their folder exists before their message is queued
const copyingIds = new Set<string>();

// Copies no queued message uses any more (the app was closed between copying and queueing, or a delete failed) would
// stay on the device for good. Only the per-message folders: files lying directly in `chat-outbox/` are older
// copies, matched by URI, and are left alone rather than risk deleting one that's still queued.
function sweepOutboxFiles(outbox: ChatMessage[]) {
  try {
    const directory = outboxDirectory();

    if (!directory.exists) {
      return;
    }

    const queuedIds = new Set(outbox.map((message) => message._id));

    directory.list().forEach((entry) => {
      if (entry instanceof Directory && !queuedIds.has(entry.name) && !copyingIds.has(entry.name)) {
        entry.delete();
      }
    });
  } catch (error) {
    reportError(error, { source: 'chat-outbox-sweep' });
  }
}

// Another account takes over this device's chat: the previous one's unsent pictures and videos must not stay on it
export function clearOutboxFiles() {
  try {
    const directory = outboxDirectory();

    if (directory.exists) {
      directory.delete();
    }
  } catch (error) {
    reportError(error, { source: 'chat-outbox-clear' });
  }
}

function outboxFileExists(uri: string) {
  try {
    return new File(uri).exists;
  } catch {
    return false;
  }
}

function deleteOutboxFile(uri: string) {
  try {
    const file = new File(uri);

    if (file.exists && file.uri.startsWith(outboxDirectory().uri)) {
      file.delete();
      // Its folder too (`chat-outbox/<message id>/`); older copies lie directly in `chat-outbox/`
      const folder = file.parentDirectory;

      if (folder.uri !== outboxDirectory().uri && folder.list().length === 0) {
        folder.delete();
      }
    }
  } catch {
    // Left behind; harmless
  }
}

export const sendChatAttachment = createAppAsyncThunk(
  'chat/sendAttachment',
  async (
    { rid, file }: { rid: string; file: { uri: string; mimeType: string; name: string; kind: ChatFileKind } },
    { dispatch, getState },
  ) => {
    const state = getState();
    const id = newChatMessageId();
    const createdAt = Date.now();

    copyingIds.add(id);

    const uri = await keepForOutbox(file.uri, id, file.name).finally(() => copyingIds.delete(id));

    dispatch(
      messageQueued({
        _id: id,
        rid,
        text: '',
        createdAt,
        userId: selectChatAuth(state)?.userId ?? selectProfile(state)?.chat_user_id ?? '',
        localFile: { ...file, uri, caption: '' },
        pending: true,
      }),
    );

    dispatch(flushChatOutbox());
  },
);
