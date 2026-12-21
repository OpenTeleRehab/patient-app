import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { ACCOUNT_DISABLED_EVENT, applyAccountDisabledPush } from '@/notifications/account-push';
import {
  applyAppointmentPush,
  APPOINTMENT_EVENT,
  type AppointmentPushData,
  refreshAppointments,
} from '@/notifications/appointment-push';
import { loadFirebaseMessaging } from '@/notifications/native-modules';
import { refreshTransfers, TRANSFER_EVENT } from '@/notifications/transfer-push';
import { markTreatmentPlanOutdated, TREATMENT_PLAN_EVENT } from '@/notifications/treatment-plan-push';
import { useCanSync, useSession } from '@/session/use-session';
import { useAppDispatch } from '@/store/hooks';

// The system doesn't show pushes while the app is open, so the app acts on them. Health workers' lists also reload on
// returning from the background, since pushes may have been missed meanwhile (patients' plan and appointments are
// reloaded then by `BackgroundSync`, also on reconnect).
export function ForegroundPushes() {
  const dispatch = useAppDispatch();
  const canSync = useCanSync();
  const { isHealthWorker } = useSession();
  // Read when a push arrives, so a connection change doesn't re-subscribe
  const latest = useRef({ canSync, isHealthWorker });

  useEffect(() => {
    latest.current = { canSync, isHealthWorker };
  }, [canSync, isHealthWorker]);

  useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    let isCancelled = false;

    loadFirebaseMessaging().then((messaging) => {
      if (!messaging || isCancelled) {
        return;
      }

      unsubscribe = messaging.onMessage(messaging.getMessaging(), (message) => {
        const eventType = message.data?.event_type;

        if (eventType === ACCOUNT_DISABLED_EVENT) {
          applyAccountDisabledPush();
        } else if (eventType === APPOINTMENT_EVENT) {
          // Also when the reload can't run now (offline login, server down), so the reminder follows the push
          applyAppointmentPush(message.data as AppointmentPushData);
          if (latest.current.canSync) {
            refreshAppointments(dispatch, latest.current.isHealthWorker);
          }
        } else if (eventType === TREATMENT_PLAN_EVENT) {
          // Fetched by `BackgroundSync` now if online, else once it is; the screens show the new plan
          markTreatmentPlanOutdated();
        } else if (eventType === TRANSFER_EVENT && latest.current.canSync && latest.current.isHealthWorker) {
          // The Transfers tab and its badge show the new invitation
          refreshTransfers(dispatch);
        }
      });
    });

    // A real return from the background (not the inactive step of opening Quick Settings)
    let previous = AppState.currentState;
    const subscription = AppState.addEventListener('change', (state) => {
      if (previous === 'background' && state === 'active' && latest.current.canSync && latest.current.isHealthWorker) {
        refreshAppointments(dispatch, true);
      }

      previous = state;
    });

    return () => {
      isCancelled = true;
      unsubscribe?.();
      subscription.remove();
    };
  }, [dispatch]);

  return null;
}
