import { router, usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';

import { routes } from '@/navigation/routes';
import { selectAuthStartRoute } from '@/store/account-slice';
import { selectPendingCallAction } from '@/store/call-slice';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { registrationCleared } from '@/store/register-slice';

// A call answered while signed out waits for the PIN: from Register, Verify phone or Forgot password (reached from
// Login), the patient is taken back to Login, where the PIN is entered and `PendingCallNotice` says why.
export function useLoginForPendingAnswer(isEnabled: boolean) {
  const dispatch = useAppDispatch();
  const pathname = usePathname();
  const pending = useAppSelector(selectPendingCallAction);
  const hasAccount = useAppSelector(selectAuthStartRoute) === 'login';
  const answeredAt = pending?.action === 'answer' ? pending.at : undefined;
  const isOnLogin = pathname === routes.login;
  const handledAt = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (answeredAt === undefined || answeredAt === handledAt.current || !isEnabled || !hasAccount) {
      return;
    }

    // Only a new answer moves the patient: leaving Login afterwards mustn't bring them back
    handledAt.current = answeredAt;

    if (isOnLogin) {
      return;
    }

    // Login stays mounted under the screens pushed from it, so its own clearing doesn't run again; answering the
    // saved account's call gives up the other registration, and the chat (off while registering) logs in again
    dispatch(registrationCleared());
    router.dismissTo(routes.login);
  }, [answeredAt, dispatch, hasAccount, isEnabled, isOnLogin]);
}
