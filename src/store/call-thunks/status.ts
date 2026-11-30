import { pushStatusToOwnDevices, setCallStatusOverRest } from '@/call/system-call';
import { chatSocket } from '@/chat/chat-socket';
import { CALL_STATUS, type CallStatus, missedCallStatus } from '@/types/chat';

// Edits a call's message to its new status; best effort (offline it's lost, and the other side times out)
// Over the socket, or the chat's REST API when the socket isn't logged in (e.g. reconnecting during a call), so a
// busy or ended status isn't lost
export const setCallStatus = (messageId: string, rid: string, status: CallStatus) =>
  chatSocket
    .updateMessage({ _id: messageId, rid, msg: status })
    .catch(() => setCallStatusOverRest(rid, messageId, status))
    .catch(() => undefined);

// Answered or declined here: the caller is told, and it no longer rings on our other devices
const setOwnAnswer = (messageId: string, rid: string, status: CallStatus) =>
  Promise.all([
    setCallStatus(messageId, rid, status),
    pushStatusToOwnDevices(messageId, rid, status).catch(() => undefined),
  ]);

export const setAnsweredStatus = (messageId: string, rid: string) => setOwnAnswer(messageId, rid, CALL_STATUS.ACCEPTED);

export const setDeclinedStatus = (messageId: string, rid: string, isVideo: boolean) =>
  setOwnAnswer(messageId, rid, missedCallStatus(isVideo));
