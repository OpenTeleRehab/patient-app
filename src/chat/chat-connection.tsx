import NetInfo from '@react-native-community/netinfo';
import { useEffect } from 'react';

import { chatSocket } from '@/chat/chat-socket';
import { selectChatUrls } from '@/chat/rocketchat-api';
import { useResumeCount } from '@/hooks/use-resume-count';
import { useCanSync } from '@/session/use-session';
import { handleCallMessage } from '@/store/call-thunks';
import { chatConnectionChanged, selectChatAuth } from '@/store/chat-connection-slice';
import { chatOwnerChanged, presenceChanged, selectChatOwnerId } from '@/store/chat-slice';
import { chatMessageReceived, clearOutboxFiles, flushChatOutbox, loadChatRooms } from '@/store/chat-thunks';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { selectIsRegistering } from '@/store/register-slice';
import { selectHasAccessToken } from '@/store/session-slice';
import { selectProfile } from '@/store/user-slice';

// Uses the saved profile's chat login, which doesn't need our API: it connects during an offline login and after
// logout (the profile is kept), so calls still ring on the login screen. Not while registering another account.
export function ChatConnection() {
  const dispatch = useAppDispatch();
  const canSync = useCanSync();
  const profile = useAppSelector(selectProfile);
  const ownerId = useAppSelector(selectChatOwnerId);
  const apiUrl = useAppSelector((state) => selectChatUrls(state).apiUrl);
  const websocketUrl = useAppSelector((state) => selectChatUrls(state).websocketUrl);
  const userId = useAppSelector(selectChatAuth)?.userId;
  const isRegistering = useAppSelector(selectIsRegistering);
  const hasSession = useAppSelector(selectHasAccessToken);
  const resumeCount = useResumeCount();
  const chatUserId = profile?.chat_user_id;
  const username = profile?.identity;
  const password = profile?.chat_password;

  // Saved chats belong to one chat user; another account signing in drops the previous one's
  useEffect(() => {
    if (chatUserId && chatUserId !== ownerId) {
      // Not for data saved before ownership was known (migrated), which is kept as this user's
      if (ownerId !== null) {
        clearOutboxFiles();
      }

      dispatch(chatOwnerChanged(chatUserId));
    }
  }, [chatUserId, dispatch, ownerId]);

  // Keyed on the credentials, not the profile: a re-login replaces the profile but is the same chat session
  useEffect(() => {
    if (isRegistering || !username || !password || !apiUrl || !websocketUrl) {
      return;
    }

    chatSocket.start(
      { apiUrl, websocketUrl, username, password },
      {
        onStatus: (update) => dispatch(chatConnectionChanged(update)),
        onMessage: (message) => {
          dispatch(chatMessageReceived(message));
          dispatch(handleCallMessage(message));
        },
        onPresence: (id, status) => dispatch(presenceChanged({ userId: id, status })),
      },
    );

    return () => chatSocket.stop();
  }, [apiUrl, dispatch, isRegistering, password, username, websocketUrl]);

  useEffect(() => {
    let wasOnline: boolean | undefined;

    return NetInfo.addEventListener((state) => {
      const isOnline = !!state.isConnected && state.isInternetReachable !== false;

      // Back online: reconnect, or check that a connection that lived through the outage still works
      if (isOnline && wasOnline === false) {
        chatSocket.checkAlive();
      }

      wasOnline = isOnline;
    });
  }, []);

  useEffect(() => {
    if (hasSession) {
      chatSocket.retryAfterRefusal();
    }
  }, [hasSession, resumeCount]);

  useEffect(() => {
    if (userId) {
      dispatch(flushChatOutbox());
    }
  }, [dispatch, userId]);

  // The rooms need both logins; the chat user must be this profile's (right after an account switch it can still
  // be the previous user's)
  const isOwnLogin = !!userId && userId === chatUserId;

  useEffect(() => {
    if (canSync && isOwnLogin) {
      dispatch(loadChatRooms());
    }
  }, [canSync, dispatch, isOwnLogin]);

  return null;
}
