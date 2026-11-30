import { Platform } from 'react-native';

import { reportError } from '@/errors/report-error';
import { loadNotifications } from '@/notifications/native-modules';
import { DEFAULT_NOTIFICATION_CHANNEL, ensureDefaultChannel } from '@/permissions';
import { persistor, store } from '@/store';
import { treatmentPlanMarkedOutdated } from '@/store/activity-slice';
import { waitForRehydration } from '@/store/rehydration';
import { selectProfile } from '@/store/user-slice';

// `event_type` of a push saying the therapist created or changed the patient's treatment plan
export const TREATMENT_PLAN_EVENT = 'treatment_plan';
export const TREATMENT_PLAN_NOTIFICATION = 'treatment-plan';

export type TreatmentPlanPushData = { title?: string; body?: string };

// Saved, as the push may arrive with the app closed or offline. Headless, the saved state has to be back first (a
// flag set before would be overwritten), and it's written at once, before the system may stop the app.
export async function markTreatmentPlanOutdated() {
  await waitForRehydration();
  // The saved profile, as there's no session when the app was closed
  if (selectProfile(store.getState())?.type === 'phc_worker') {
    return;
  }

  store.dispatch(treatmentPlanMarkedOutdated());
  await persistor.flush();
}

export async function showTreatmentPlanNotification({ title, body }: TreatmentPlanPushData) {
  try {
    const Notifications = await loadNotifications();

    if (!Notifications || !title) {
      return;
    }

    await ensureDefaultChannel(Notifications);
    await Notifications.scheduleNotificationAsync({
      content: { title, body: body ?? '', data: { type: TREATMENT_PLAN_NOTIFICATION } },
      trigger: Platform.OS === 'android' ? { channelId: DEFAULT_NOTIFICATION_CHANNEL } : null,
    });
  } catch (error) {
    reportError(error, { action: 'showTreatmentPlanNotification' });
  }
}
