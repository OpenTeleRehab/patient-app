import { useEffect } from 'react';
import { AppState } from 'react-native';

import { setCallKitHandlers } from '@/call/callkit';
import { CallScreen } from '@/components/call/call-screen';
import { addForegroundCallListener } from '@/modules/voip-push';
import { dismissJoinCallNotifications } from '@/notifications/join-call';
import { useCanSync } from '@/session/use-session';
import { selectPendingCallAction } from '@/store/call-slice';
import {
  completePendingCallAction,
  endCall,
  handOverRingingCall,
  ringPushedCall,
  ringWaitingCall,
} from '@/store/call-thunks';
import { selectChatAuth } from '@/store/chat-connection-slice';
import { selectChatRooms } from '@/store/chat-slice';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { parseVoipCall } from '@/utils/voip-call';

// Mounted also signed out: the chat stays connected, so calls ring on the login screen, and an answer there is
// finished after signing in.
export function CallManager() {
  const dispatch = useAppDispatch();
  const canSync = useCanSync();
  const isChatLoggedIn = !!useAppSelector(selectChatAuth);
  const pending = useAppSelector(selectPendingCallAction);
  const isAnswerWaiting = pending?.action === 'answer';
  const rooms = useAppSelector(selectChatRooms);

  // A call still ringing for us when the app is opened, or once the rooms (re)load after the chat logs in
  useEffect(() => {
    dispatch(ringWaitingCall());
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        dispatch(ringWaitingCall());
      }
    });

    return () => subscription.remove();
  }, [dispatch, rooms]);

  // iOS, the app open: rung here instead of on the CallKit screen. Listened to only while this is mounted, so a push
  // that comes before the call screen can show (start-up) still rings with CallKit.
  useEffect(
    () =>
      addForegroundCallListener((payload) => {
        const call = parseVoipCall(payload);

        if (call) {
          dispatch(ringPushedCall(call));
        }
      }),
    [dispatch],
  );

  // Ringing here when the app is left: the system call screen rings it instead
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        dispatch(handOverRingingCall());
      }
    });

    return () => subscription.remove();
  }, [dispatch]);

  // iOS: hung up from the lock screen or status bar
  useEffect(() => {
    setCallKitHandlers({ onHangUp: () => dispatch(endCall()) });
    return () => setCallKitHandlers({ onHangUp: undefined });
  }, [dispatch]);

  useEffect(() => {
    if (pending && canSync && isChatLoggedIn) {
      dispatch(completePendingCallAction());
    }
  }, [canSync, dispatch, isChatLoggedIn, pending]);

  // The "sign in to join" prompt goes once the answer is joined, dropped or hung up
  useEffect(() => {
    if (!isAnswerWaiting) {
      dismissJoinCallNotifications();
    }
  }, [isAnswerWaiting]);

  // Also signed out, and in Expo Go, where calls ring but can't be joined (`acceptCall`)
  return <CallScreen />;
}
