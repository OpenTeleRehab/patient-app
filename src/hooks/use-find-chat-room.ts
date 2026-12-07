import { useEffect, useRef, useState } from 'react';

import { useCanSync, useIsOnline } from '@/session/use-session';
import { selectChatAuth, selectIsLoadingChatRooms } from '@/store/chat-connection-slice';
import { selectChatRoom } from '@/store/chat-slice';
import { loadChatRooms } from '@/store/chat-thunks';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { selectProfile } from '@/store/user-slice';

// Then the chat says there's no conversation, rather than spinning while the session or the chat can't get ready
// (an offline login whose re-login keeps failing). The rooms still load when they can, and the chat then shows.
const FIND_TIMEOUT = 20_000;

// A notification may open a chat whose room isn't saved yet (a contact assigned since): the rooms are loaded once more
// for it, as soon as the chat and the session are ready. True until that's done.
export function useFindChatRoom(roomId: string) {
  const dispatch = useAppDispatch();
  const isOnline = useIsOnline();
  const canSync = useCanSync();
  const isMissing = !useAppSelector((state) => selectChatRoom(state, roomId));
  const chatUserId = useAppSelector(selectProfile)?.chat_user_id;
  const isOwnLogin = useAppSelector(selectChatAuth)?.userId === chatUserId;
  const isLoading = useAppSelector(selectIsLoadingChatRooms);
  const isRequested = useRef(false);
  const [isSearched, setIsSearched] = useState(false);
  const [hasTimedOut, setHasTimedOut] = useState(false);
  const isFinding = isMissing && isOnline && !isSearched && !hasTimedOut;

  useEffect(() => {
    // One already running (the chat just logged in) is waited for, and may be enough
    if (!isMissing || !canSync || !isOwnLogin || isLoading || isRequested.current) {
      return;
    }

    isRequested.current = true;
    dispatch(loadChatRooms()).finally(() => setIsSearched(true));
  }, [canSync, dispatch, isLoading, isMissing, isOwnLogin]);

  useEffect(() => {
    if (!isFinding) {
      return;
    }

    const timer = setTimeout(() => setHasTimedOut(true), FIND_TIMEOUT);

    return () => clearTimeout(timer);
  }, [isFinding]);

  return isFinding;
}
