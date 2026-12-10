import { Platform } from 'react-native';

import { reportError } from '@/errors/report-error';
import {
  APPOINTMENT_NOTIFICATION,
  cancelAppointmentReminder,
  rebuildAppointmentReminders,
} from '@/notifications/appointment-reminder-scheduler';
import { loadNotifications } from '@/notifications/native-modules';
import { DEFAULT_NOTIFICATION_CHANNEL, ensureDefaultChannel } from '@/permissions';
import { type AppDispatch, persistor, store } from '@/store';
import { api } from '@/store/api';
import { reloadAppointments } from '@/store/api/appointment-api';
import { appointmentPushed } from '@/store/appointment-slice';
import { phcPatientAppointmentPushed } from '@/store/phc-upcoming-slice';
import { waitForRehydration } from '@/store/rehydration';
import { selectHasAccessToken, selectIsHealthWorker } from '@/store/session-slice';
import { selectProfile } from '@/store/user-slice';
import { appointmentFromPush, type AppointmentPushData, appointmentRefFromPush } from '@/utils/appointment-push';
import { isAcceptedByBoth } from '@/utils/appointment-reminders';
import { formatClockTime, formatDate, fromUtc } from '@/utils/date';

export type { AppointmentPushData } from '@/utils/appointment-push';

// `event_type` of an appointment push: one was created, changed, accepted or cancelled
export const APPOINTMENT_EVENT = 'appointment';

const dateTime = (utc: string) => {
  const date = fromUtc(utc);

  return `${formatDate(date)} ${formatClockTime(date)}`;
};

export async function showAppointmentPushNotification(push: AppointmentPushData) {
  const { title, start_date, end_date } = push;
  const appointment = appointmentRefFromPush(push);

  try {
    const Notifications = await loadNotifications();

    if (!Notifications || !title) {
      return;
    }

    await ensureDefaultChannel(Notifications);
    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body: start_date && end_date ? `${dateTime(start_date)} - ${dateTime(end_date)}` : '',
        data: {
          type: APPOINTMENT_NOTIFICATION,
          ...(appointment && { appointmentId: appointment.id, appointmentKind: appointment.kind }),
        },
      },
      trigger: Platform.OS === 'android' ? { channelId: DEFAULT_NOTIFICATION_CHANNEL } : null,
    });
  } catch (error) {
    reportError(error, { action: 'showAppointmentPushNotification' });
  }
}

// The saved appointment takes what the push says and the reminders are rebuilt, so one both sides have now accepted
// reminds 10 minutes before, and one cancelled or declined no longer does, without the app being opened (closed,
// there's no session to reload the list). The reload that follows, when it can run, has the last word. For the
// patient it's about, or the health worker it's with (the patient service's pushes reach both; the therapist
// service's, between health workers, don't say enough).
export async function applyAppointmentPush(data: AppointmentPushData) {
  const appointment = appointmentFromPush(data);

  if (!appointment) {
    return;
  }

  try {
    // Headless, the saved state (and the translations) has to be back first, or the change is overwritten
    await waitForRehydration();
    const profile = selectProfile(store.getState());

    // Only the account saved here (a shared phone may still get another account's pushes)
    if (profile?.type === 'phc_worker' && profile.id === appointment.therapist_id) {
      store.dispatch(phcPatientAppointmentPushed(appointment));
    } else if (profile && profile.type !== 'phc_worker' && profile.id === appointment.patient_id) {
      store.dispatch(appointmentPushed(appointment));
    } else {
      return;
    }

    // Written at once, before the system may stop the app
    await persistor.flush();
    await rebuildAppointmentReminders();
    if (!isAcceptedByBoth(appointment)) {
      await cancelAppointmentReminder({ kind: 'patient', id: appointment.id });
    }
  } catch (error) {
    reportError(error, { action: 'applyAppointmentPush' });
  }
}

// Reloading the lists also refreshes their saved copies, the Home card and the tab badges
export function refreshAppointments(dispatch: AppDispatch, isHealthWorker: boolean) {
  if (isHealthWorker) {
    dispatch(api.util.invalidateTags(['PhcAppointment']));
  } else {
    reloadAppointments(dispatch);
  }
}

// A push received with the app in the background but still running, signed in: the lists reload now. Closed (no
// session, the token isn't saved), they reload on opening it.
export function refreshAppointmentsInBackground() {
  const state = store.getState();

  if (selectHasAccessToken(state)) {
    refreshAppointments(store.dispatch, selectIsHealthWorker(state));
  }
}
