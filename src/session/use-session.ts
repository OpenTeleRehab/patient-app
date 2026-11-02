import { useNetInfo } from '@react-native-community/netinfo';
import { useEffect, useRef, useState } from 'react';

import { logout, relogin } from '@/store/auth-thunks';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import {
  selectHasAccessToken,
  selectIsHealthWorker,
  selectIsOfflineSession,
  selectIsPatient,
  selectSession,
  type Session,
  signedIn,
} from '@/store/session-slice';

export type { UserType } from '@/store/session-slice';

export function useSession() {
  const dispatch = useAppDispatch();

  return {
    session: useAppSelector(selectSession),
    isPatient: useAppSelector(selectIsPatient),
    isHealthWorker: useAppSelector(selectIsHealthWorker),
    signIn: (session: Session) => dispatch(signedIn(session)),
    signOut: () => dispatch(logout()),
  };
}

// Same rule as the store's `refetchOnReconnect`: connected, and internet not known to be unreachable
export function useIsOnline() {
  const { isConnected, isInternetReachable } = useNetInfo();

  return !!isConnected && isInternetReachable !== false;
}

// Online with a real server token: gate network syncs of offline-queued data on this. False during an offline
// login until `useOfflineRelogin` has refreshed the session.
export function useCanSync() {
  const isOnline = useIsOnline();
  const hasAccessToken = useAppSelector(selectHasAccessToken);

  return isOnline && hasAccessToken;
}

// Seconds between re-login attempts while the server can't be reached (5xx, timeout); the last repeats
const RELOGIN_RETRY_DELAYS = [5, 15, 30, 60];

// After an offline login, logs in again once online, then with a growing delay while the server doesn't answer
// (already online, so no network change will trigger it). A server rejection signs the user out.
export function useOfflineRelogin() {
  const dispatch = useAppDispatch();
  const isOnline = useIsOnline();
  const isOffline = useAppSelector(selectIsOfflineSession);
  const isRelogging = useRef(false);
  const failures = useRef(0);
  const retryTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Bumped to run the effect again: by the retry timer, and when an attempt ends
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!isOffline) {
      failures.current = 0;
    }

    if (!isOnline || !isOffline || isRelogging.current) {
      return;
    }

    clearTimeout(retryTimer.current);
    isRelogging.current = true;
    dispatch(relogin())
      .unwrap()
      .then(
        (outcome) => outcome === 'unreachable',
        () => true,
      )
      .then((shouldRetry) => {
        isRelogging.current = false;
        if (!shouldRetry) {
          // Signed in, or out; or a logout came meanwhile and a new offline login waits for its own re-login
          failures.current = 0;
          setRetry((count) => count + 1);
          return;
        }

        const delay = RELOGIN_RETRY_DELAYS[Math.min(failures.current, RELOGIN_RETRY_DELAYS.length - 1)];

        failures.current += 1;
        retryTimer.current = setTimeout(() => setRetry((count) => count + 1), delay * 1000);
      });
  }, [dispatch, isOnline, isOffline, retry]);

  useEffect(() => () => clearTimeout(retryTimer.current), []);
}
