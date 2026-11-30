export const CHAT_OUTBOX_FOLDER = 'chat-outbox';

// A queued attachment's saved URI is absolute, and iOS may move the app's data folder on an update: the part after
// `chat-outbox/` is put under where that folder is now, so an attachment queued before the update is still found
export function rebaseOutboxUri(uri: string, outboxDirectoryUri: string) {
  const marker = `/${CHAT_OUTBOX_FOLDER}/`;
  const index = uri.lastIndexOf(marker);

  return index === -1 ? uri : `${outboxDirectoryUri.replace(/\/+$/, '')}/${uri.slice(index + marker.length)}`;
}

export type OutboxFailureAction = 'stop' | 'drop' | 'keep';

// What the outbox does with an attachment that couldn't be sent. `stop`: the chat is gone, so nothing after it can
// go either. `drop`: refused for good (too large, a room that no longer exists), so sending it again would only
// fail again on every flush. `keep`: it failed while the chat is up, or was refused for now (server fault,
// session); it's tried again later, and the rest still go.
export function attachmentFailureAction(
  failure: { network: boolean; status?: number },
  isChatReady: boolean,
  isPermanentRefusalStatus: (status: number | undefined) => boolean,
): OutboxFailureAction {
  if (failure.network) {
    return isChatReady ? 'keep' : 'stop';
  }

  return isPermanentRefusalStatus(failure.status) ? 'drop' : 'keep';
}
