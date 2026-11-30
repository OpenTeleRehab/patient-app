import type { Call } from '@/store/call-slice';
import { isEndedCall, type RocketChatMessage } from '@/types/chat';

// A call status from the chat stream, or from a push (no `u`: only the other side of the room sends us one)
// `byOwnAccount`: changed by our own account, i.e. declined on another of our devices (a health worker can be signed in
// on several), which isn't a missed call here
export type CallStatusMessage = Pick<RocketChatMessage, '_id' | 'msg' | 'rid'> & {
  u?: { _id: string };
  byOwnAccount?: boolean;
};

// The therapist web app ends a call someone joined with a new message in each participant's room, not an edit of
// its start message, so it's matched by room and sender rather than by id. Only once answered: while it rings, the
// caller's own message turns missed instead.
export const isEndedByCaller = (
  call: Pick<Call, 'direction' | 'phase' | 'rid' | 'roomId'> | null | undefined,
  message: Pick<CallStatusMessage, 'msg' | 'rid' | 'u'>,
) =>
  call?.direction === 'incoming' &&
  (call.phase === 'connecting' || call.phase === 'active') &&
  isEndedCall(message.msg ?? '') &&
  message.rid === call.rid &&
  (message.u === undefined || message.u._id === call.roomId);
