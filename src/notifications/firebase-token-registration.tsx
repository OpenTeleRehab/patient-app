import { useEffect, useRef } from 'react';

import { reportError } from '@/errors/report-error';
import { addVoipTokenListener, getVoipToken } from '@/modules/voip-push';
import { loadFirebaseMessaging } from '@/notifications/native-modules';
import { useCanSync } from '@/session/use-session';
import { registerFirebaseToken } from '@/store/auth-thunks';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { selectProfile } from '@/store/user-slice';

// Sent once per account and token whenever the session can sync (so also after a re-login or a reinstall), and again
// when Firebase rotates the token. On iOS the PushKit token goes with it, and both are sent again when that one
// arrives or changes: the server keeps them as a pair, and one sent without it stops VoIP pushes to the device.
export function FirebaseTokenRegistration() {
  const dispatch = useAppDispatch();
  const canSync = useCanSync();
  // The session's user type, not the optional `profile.type`: a patient and a health worker can share an id, and
  // the type also decides the API the token goes to (patient or therapist)
  const accountId = useAppSelector((state) => {
    const profile = selectProfile(state);
    const userType = state.session.session?.userType;

    return profile && userType ? `${userType}:${profile.id}` : undefined;
  });
  // The account and tokens last sent, so going offline and back doesn't send them again
  const lastSent = useRef<string>(undefined);

  useEffect(() => {
    if (!canSync || !accountId) {
      return;
    }

    let isCancelled = false;
    let stopListening: (() => void) | undefined;
    let firebaseToken: string | undefined;

    const send = () => {
      const voipToken = getVoipToken();
      const key = `${accountId}:${firebaseToken}:${voipToken ?? ''}`;

      if (firebaseToken && lastSent.current !== key) {
        lastSent.current = key;
        dispatch(registerFirebaseToken({ firebaseToken, voipToken }));
      }
    };

    const stopListeningVoip = addVoipTokenListener(send);

    (async () => {
      try {
        const firebaseMessaging = await loadFirebaseMessaging();

        if (!firebaseMessaging || isCancelled) {
          return;
        }

        // getToken / onTokenRefresh are deprecated for Installation ID messaging, but that sends an Installation ID rather
        // than the FCM token the server pushes to. They keep working while the opt-in flag is off; switch with the backend.
        const { getMessaging, getToken, onTokenRefresh } = firebaseMessaging;
        const messaging = getMessaging();
        const token = await getToken(messaging);

        if (isCancelled) {
          return;
        }

        firebaseToken = token;
        send();
        stopListening = onTokenRefresh(messaging, (refreshed) => {
          firebaseToken = refreshed;
          send();
        });
      } catch (error) {
        // e.g. no Google Play services, or no APNs token on an iOS simulator; pushes just won't arrive
        reportError(error, { source: 'firebase-token' });
      }
    })();

    return () => {
      isCancelled = true;
      stopListening?.();
      stopListeningVoip();
    };
  }, [canSync, accountId, dispatch]);

  return null;
}
