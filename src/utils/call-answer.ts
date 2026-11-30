import type { PendingCallAction } from '@/store/call-slice';
import { CALL_STATUS, isCallStart, isMissedCall } from '@/types/chat';

type CanJoinAnswerInput = {
  pending: Pick<PendingCallAction, 'at'>;
  // The call's message as this device knows it, if at all
  messageText: string | undefined;
  hasOtherCall: boolean;
  now: number;
  ringTimeout: number;
};

// An answer from the system call screen can still be joined: within the ringing time, the caller hasn't given up
// (their message is no longer a call start once it's missed or ended), and no other call has started meanwhile.
// "Accepted" is still joinable: an answer made signed out tells the caller at once, before the PIN.
export const canJoinAnswer = ({ pending, messageText, hasOtherCall, now, ringTimeout }: CanJoinAnswerInput) => {
  const hasStopped = messageText !== undefined && !isCallStart(messageText) && messageText !== CALL_STATUS.ACCEPTED;

  return now - pending.at <= ringTimeout && !hasStopped && !hasOtherCall;
};

// Ringing time, as `RING_TIMEOUT` (src/call/system-call.ts, which imports the store, so it can't be shared from there)
export const ANSWER_WAIT = 60_000;

// An answer waiting to be joined (e.g. for the PIN): the user is taken, so other calls get busy. Only within the
// ringing time; after it the answer is dropped anyway.
export const isAnswerWaiting = (pending: PendingCallAction | null, now = Date.now()): pending is PendingCallAction =>
  pending?.action === 'answer' && now - pending.at < ANSWER_WAIT;

// The call an answer waits for (e.g. the PIN) was given up by the caller: ended (they hung up, or their app did after
// waiting alone), missed (their ringing time), or busy. "Accepted" isn't: an answer made signed out sends it itself.
export const isAnswerCalledOff = (
  pending: Pick<PendingCallAction, 'action' | 'messageId'> | null,
  messageId: string,
  text: string,
) =>
  pending?.action === 'answer' &&
  pending.messageId === messageId &&
  (isMissedCall(text) ||
    text === CALL_STATUS.AUDIO_ENDED ||
    text === CALL_STATUS.VIDEO_ENDED ||
    text === CALL_STATUS.BUSY);
