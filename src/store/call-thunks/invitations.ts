import { RING_TIMEOUT } from '@/call/system-call';
import { chatSocket } from '@/chat/chat-socket';
import i18n from '@/i18n';
import { invitationClosed, invitationSent, selectCall } from '@/store/call-slice';
import { selectChatAuth } from '@/store/chat-connection-slice';
import { selectChatRoom } from '@/store/chat-slice';
import { chatMessageReceived, newChatMessageId, notifyRecipient } from '@/store/chat-thunks';
import { createAppAsyncThunk } from '@/store/thunk';
import { toast } from '@/toast';
import { CALL_STATUS, missedCallStatus, type RocketChatMessage } from '@/types/chat';

import { pushCallStatus, showCallNotice } from './actions';
import { setCallStatus } from './status';
import { invitationTimers } from './timers';

// An invitation is a call of its own in their room, whose answer joins the same Twilio room (named after us)
export const inviteToCall = createAppAsyncThunk(
  'call/invite',
  async ({ rid, isVideo }: { rid: string; isVideo: boolean }, { dispatch, getState }) => {
    const state = getState();
    const call = selectCall(state);
    const room = selectChatRoom(state, rid);
    const auth = selectChatAuth(state);

    if (!call || call.direction !== 'outgoing' || !room || !auth || !chatSocket.isReady) {
      return;
    }

    const messageId = newChatMessageId();
    const text = isVideo ? CALL_STATUS.VIDEO_STARTED : CALL_STATUS.AUDIO_STARTED;

    dispatch(invitationSent({ rid, messageId, username: room.contact.username, isVideo }));
    try {
      const saved = (await chatSocket.sendMessage({ _id: messageId, rid, msg: text })) as RocketChatMessage | undefined;

      if (saved?._id) {
        dispatch(chatMessageReceived(saved));
      }
    } catch {
      toast.error(i18n.t('error.message.network.error'));
      dispatch(invitationClosed(messageId));
      return;
    }

    dispatch(
      notifyRecipient({ message: { _id: messageId, rid, text, createdAt: Date.now(), userId: auth.userId }, room }),
    );

    invitationTimers.set(
      messageId,
      setTimeout(() => {
        invitationTimers.delete(messageId);
        const invitation = selectCall(getState())?.invitations.find((item) => item.messageId === messageId);

        if (invitation?.status === 'ringing') {
          const status = missedCallStatus(isVideo);

          setCallStatus(messageId, rid, status);
          dispatch(pushCallStatus({ messageId, rid, status }));
          dispatch(invitationClosed(messageId));
          dispatch(showCallNotice(`${room.name} · ${i18n.t(missedCallStatus(isVideo))}`));
        }
      }, RING_TIMEOUT),
    );
  },
);
