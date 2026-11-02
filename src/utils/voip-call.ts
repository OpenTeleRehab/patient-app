import { CALL_STATUS, isCallStart } from '@/types/chat';

export type VoipCall = {
  messageId: string;
  rid: string;
  isVideo: boolean;
  peerName: string;
  // A Twilio access token for this call's room only, issued by the server for us: a call answered on the lock screen
  // without a session joins with it (audio only) instead of waiting for the PIN. Absent from servers without it.
  callToken?: string;
};

const text = (value: unknown) => (typeof value === 'string' ? value : '');

// The VoIP push's payload, as the server sends it to APNs and the native side passes it on: the call message's
// `_id` and `rid`, the caller's name as `title`, the call status as `body` and the room token as `call_token`. Null
// when it isn't a call start.
export function parseVoipCall(payload: unknown): VoipCall | null {
  const data = payload && typeof payload === 'object' ? (payload as Record<string, unknown>) : {};
  const messageId = text(data._id);
  const rid = text(data.rid);
  const body = text(data.body);

  if (!messageId || !rid || !isCallStart(body)) {
    return null;
  }

  return {
    messageId,
    rid,
    isVideo: body === CALL_STATUS.VIDEO_STARTED,
    peerName: text(data.title),
    callToken: text(data.call_token) || undefined,
  };
}
