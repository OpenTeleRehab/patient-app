import { isRunningInExpoGo } from 'expo';

import { endLeftoverSystemCalls, showSystemCall } from '@/call/system-call';
import { ACCOUNT_DISABLED_EVENT, applyAccountDisabledPush } from '@/notifications/account-push';
import {
  applyAppointmentPush,
  APPOINTMENT_EVENT,
  type AppointmentPushData,
  refreshAppointmentsInBackground,
  showAppointmentPushNotification,
} from '@/notifications/appointment-push';
import {
  markTreatmentPlanOutdated,
  showTreatmentPlanNotification,
  TREATMENT_PLAN_EVENT,
  type TreatmentPlanPushData,
} from '@/notifications/treatment-plan-push';
import { store } from '@/store';
import { applyCallStatus, handleCallStart } from '@/store/call-thunks';
import { waitForRehydration } from '@/store/rehydration';
import { selectProfile } from '@/store/user-slice';
import { CALL_STATUS, isCallStart } from '@/types/chat';
import { pushSenderName } from '@/utils/push-sender';

// `body` is the message text, which for a call is its status
type ChatPushData = { _id?: string; rid?: string; title?: string; body?: string };

const CALL_CLOSING_STATUSES: string[] = [
  CALL_STATUS.ACCEPTED,
  CALL_STATUS.AUDIO_MISSED,
  CALL_STATUS.VIDEO_MISSED,
  CALL_STATUS.AUDIO_ENDED,
  CALL_STATUS.VIDEO_ENDED,
  CALL_STATUS.BUSY,
];

// Registered from the entry file before the app starts, so it also runs headless. In the foreground the chat
// socket delivers calls instead.
export function registerBackgroundMessageHandler() {
  if (isRunningInExpoGo()) {
    return;
  }

  // React Native Firebase throws on import in Expo Go, so it's required here rather than imported at the top
  const { getMessaging, setBackgroundMessageHandler } =
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- never loaded in Expo Go
    require('@react-native-firebase/messaging') as typeof import('@react-native-firebase/messaging');

  endLeftoverSystemCalls();
  setBackgroundMessageHandler(getMessaging(), async (message) => {
    if (message.data?.event_type === ACCOUNT_DISABLED_EVENT) {
      await applyAccountDisabledPush();
      return;
    }

    if (message.data?.event_type === APPOINTMENT_EVENT) {
      await showAppointmentPushNotification(message.data as AppointmentPushData);
      await applyAppointmentPush(message.data as AppointmentPushData);
      refreshAppointmentsInBackground();
      return;
    }

    // The treatment plan changed: flagged (saved, for when the app was closed and has no session to fetch it) and
    // fetched by `BackgroundSync` as soon as it can sync, at once if the app is still running signed in; and shown as
    // a notification
    if (message.data?.event_type === TREATMENT_PLAN_EVENT) {
      await markTreatmentPlanOutdated();
      await showTreatmentPlanNotification(message.data as TreatmentPlanPushData);
      return;
    }

    const data = (message.data ?? {}) as ChatPushData;
    const body = String(data.body ?? '');

    if (!data._id || !data.rid) {
      return;
    }

    if (isCallStart(body)) {
      // Busy, or the same caller starting again, as the chat stream (`handleCallMessage`) would; that one may say so
      // too, and the same status twice is harmless. This one also works without the socket.
      const decision = await store.dispatch(handleCallStart({ _id: data._id, rid: data.rid })).unwrap();

      if (decision === 'ring') {
        await showSystemCall({
          messageId: data._id,
          rid: data.rid,
          isVideo: body === CALL_STATUS.VIDEO_STARTED,
          peerName: data.title ?? '',
        });
      }
    } else if (CALL_CLOSING_STATUSES.includes(body)) {
      // Also for the call in the app (ringing when the app was left, or joined): the chat socket may not be there
      // to say so. One from our own name was declined on another of our devices (`pushStatusToOwnDevices`).
      await waitForRehydration();
      const profile = selectProfile(store.getState());
      const byOwnAccount = !!profile && data.title === pushSenderName(profile);

      await store.dispatch(applyCallStatus({ _id: data._id, rid: data.rid, msg: body, byOwnAccount }));
    }
  });
}
