import type { Call, PendingCallAction } from '@/store/call-slice';
import { isAnswerWaiting } from '@/utils/call-answer';

type CallState = Pick<Call, 'direction' | 'phase' | 'rid' | 'roomId' | 'unanswered' | 'ringingSince'>;

// A call that's over but still in the store: ours showing busy / missed for a moment, or one ringing past the
// ringing time. Their timers are JS timers, which Android pauses in the background, so such a call outlived them
// there and answered every later call busy.
export const isCallOver = (call: CallState, now: number, ringTimeout: number) =>
  !!call.unanswered ||
  ((call.phase === 'incoming' || call.phase === 'outgoing') && now - call.ringingSince >= ringTimeout);

export type CallStartDecision =
  // Nothing going on (a call that's over doesn't count): ring it
  | 'ring'
  // In another call, an answer to another caller waits (e.g. for the PIN), or another call rings on the system call
  // screen
  | 'busy'
  // The caller of the answer waiting started again (e.g. their side rang again once we came online): it's the same
  // Twilio room (named after the caller), so the answer follows the new message
  | 'follow-answer'
  // The caller of the call ringing or joined here started again: the call follows the new message
  | 'follow-call';

type CallStartInput = {
  call: CallState | null;
  pending: PendingCallAction | null;
  rid: string;
  // Who started it; undefined for a push, which only the other side of the room sends us
  senderId?: string;
  // The rooms whose calls ring on the system call screen. The same room's is the caller starting again, which
  // replaces it.
  systemCallRooms: string[];
  now: number;
  ringTimeout: number;
};

// What a call start from someone else means here. Shared by the chat stream (`handleCallMessage`) and the background
// push handler, so the two answer the same.
export function decideCallStart({
  call,
  pending,
  rid,
  senderId,
  systemCallRooms,
  now,
  ringTimeout,
}: CallStartInput): CallStartDecision {
  if (isAnswerWaiting(pending, now) && pending.rid === rid) {
    return 'follow-answer';
  }

  const current = call && !isCallOver(call, now, ringTimeout) ? call : null;

  if (
    current?.direction === 'incoming' &&
    current.rid === rid &&
    (senderId === undefined || current.roomId === senderId)
  ) {
    return 'follow-call';
  }

  const isRingingElsewhere = systemCallRooms.some((room) => room !== rid);

  return current || isAnswerWaiting(pending, now) || isRingingElsewhere ? 'busy' : 'ring';
}
