import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import { reportError } from '@/errors/report-error';
import i18n from '@/i18n';
import { latestRun } from '@/notifications/latest-run';
import { loadNotifications } from '@/notifications/native-modules';
import { DEFAULT_NOTIFICATION_CHANNEL, ensureDefaultChannel, requestExactAlarmPermission } from '@/permissions';
import { type RootState, store } from '@/store';
import { APPOINTMENT_PAGE_SIZE } from '@/store/api/appointment-api';
import { selectUpcomingAppointments, selectUpcomingPageEnd } from '@/store/appointment-slice';
import { selectPhcUpcomingWithPatients, selectPhcUpcomingWithWorkers } from '@/store/phc-upcoming-slice';
import { selectPatientPhcWorkers, selectTherapists } from '@/store/therapist-slice';
import { selectProfile } from '@/store/user-slice';
import type { AppointmentRef } from '@/types/appointment';
import {
  appointmentReminderId,
  isAcceptedByBoth,
  planAppointmentReminders,
  type PlannedReminder,
  type ReminderAppointment,
  reminderKey,
  reminderKeyStart,
} from '@/utils/appointment-reminders';
import { careProviderName } from '@/utils/care-provider';
import { formatClockTime, fromUtc } from '@/utils/date';
import { phcReminderAppointments } from '@/utils/phc-appointment';

// `data.type` of the appointment notifications the app shows (reminders and pushes): tapping opens Appointments
export const APPOINTMENT_NOTIFICATION = 'appointment';

// `reminderKey`s of the reminders made (scheduled or shown), until their appointment starts
const MADE_KEY = '@patient-app:appointmentRemindersMade';

// Undefined when it can't be read: then no reminder is shown at once, rather than one that may have gone off already
async function readMade(): Promise<Set<string> | undefined> {
  try {
    const saved: unknown = JSON.parse((await AsyncStorage.getItem(MADE_KEY)) ?? '[]');

    return new Set(Array.isArray(saved) ? saved.filter((key) => typeof key === 'string') : []);
  } catch (error) {
    reportError(error, { action: 'readAppointmentRemindersMade' });
    return undefined;
  }
}

// Written only when it changes: every rebuild schedules the coming reminders again, under keys already saved
async function saveMade(previous: ReadonlySet<string>, added: string[], now: number) {
  const keys = new Set([...previous, ...added].filter((key) => reminderKeyStart(key) > now));

  if (keys.size !== previous.size || [...keys].some((key) => !previous.has(key))) {
    await AsyncStorage.setItem(MADE_KEY, JSON.stringify([...keys]));
  }
}

// The saved profile rather than the session: reminders follow the saved lists while signed out too, and a push may
// arrive with the app closed. No account, none.
// `pageEnd` as `planAppointmentReminders` takes it
function reminderAppointments(state: RootState): {
  appointments: ReminderAppointment[];
  pageEnd: number | null | undefined;
} {
  const profile = selectProfile(state);

  if (!profile) {
    return { appointments: [], pageEnd: null };
  }

  // The server sends a health worker's lists whole
  if (profile.type === 'phc_worker') {
    return {
      appointments: phcReminderAppointments(
        selectPhcUpcomingWithPatients(state),
        selectPhcUpcomingWithWorkers(state),
        profile.id,
      ),
      pageEnd: null,
    };
  }

  // The saved list isn't cleared when another patient registers on a shared phone, so until their list loads it's
  // still the previous patient's
  const saved = selectUpcomingAppointments(state);
  const therapists = selectTherapists(state);
  const phcWorkers = selectPatientPhcWorkers(state);
  const appointments = saved
    .filter(({ patient_id }) => patient_id === profile.id)
    .map((appointment): ReminderAppointment => ({
      kind: 'patient',
      id: appointment.id,
      start_date: appointment.start_date,
      end_date: appointment.end_date,
      isAccepted: isAcceptedByBoth(appointment),
      withName: careProviderName(appointment.therapist_id, therapists, phcWorkers),
    }));
  const savedPageEnd = selectUpcomingPageEnd(state);

  return {
    appointments,
    // Where the page ends says nothing about another patient's list
    pageEnd:
      appointments.length < saved.length
        ? null
        : typeof savedPageEnd === 'string'
          ? fromUtc(savedPageEnd).getTime()
          : savedPageEnd,
  };
}

// Takes the state as its input, rather than reading the store itself, so that `latestRun` applies the newest state
// when calls pile up while a rebuild runs.
const rebuild = latestRun(async (state: RootState) => {
  try {
    const Notifications = await loadNotifications();

    if (!Notifications) {
      return;
    }

    const { appointments, pageEnd } = reminderAppointments(state);
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    const made = await readMade();
    const { schedule, showNow, cancel } = planAppointmentReminders({
      appointments,
      pageEnd,
      pageSize: APPOINTMENT_PAGE_SIZE,
      scheduled: scheduled.map(({ identifier, content }) => ({
        identifier,
        startsAt: Number((content.data as { startsAt?: unknown } | null)?.startsAt) || undefined,
      })),
      made,
    });

    await Promise.all(cancel.map((identifier) => Notifications.cancelScheduledNotificationAsync(identifier)));

    const added: string[] = [];
    // As the appointment pushes are shown: Android needs the channel, iOS takes no trigger
    const immediate = Platform.OS === 'android' ? { channelId: DEFAULT_NOTIFICATION_CHANNEL } : null;

    const make = async ({ appointment, identifier, startsAt, at }: PlannedReminder, immediately: boolean) => {
      // One failing (e.g. Android's limit on alarms) mustn't leave the appointments after it without a reminder
      try {
        await Notifications.scheduleNotificationAsync({
          identifier,
          content: {
            title: `${i18n.t('appointment.appointment_with')} ${appointment.withName}`.trim(),
            body: `${formatClockTime(new Date(startsAt))} - ${formatClockTime(fromUtc(appointment.end_date))}`,
            data: {
              type: APPOINTMENT_NOTIFICATION,
              startsAt,
              appointmentId: appointment.id,
              appointmentKind: appointment.kind,
            },
          },
          trigger: immediately
            ? immediate
            : {
                type: Notifications.SchedulableTriggerInputTypes.DATE,
                date: at,
                channelId: DEFAULT_NOTIFICATION_CHANNEL,
              },
        });

        added.push(reminderKey(identifier, startsAt));
      } catch (error) {
        reportError(error, { action: 'scheduleAppointmentReminder', appointmentId: appointment.id });
      }
    };

    if (schedule.length > 0 || showNow.length > 0) {
      await ensureDefaultChannel(Notifications);
      for (const reminder of schedule) {
        await make(reminder, false);
      }

      for (const reminder of showNow) {
        await make(reminder, true);
      }
    }

    // Unreadable, it's left as it is rather than overwritten with only this rebuild's reminders
    if (made) {
      await saveMade(made, added, Date.now());
    }
  } catch (error) {
    reportError(error, { action: 'rebuildAppointmentReminders' });
  }
});

// For a push saying the appointment is no longer accepted by both (edited back to invited, declined, cancelled). A
// rebuild already cancels its reminder when it's on the saved page; this covers one past the end of a full page,
// which the rebuild keeps as possibly still accepted. A rebuild never schedules one that isn't on the page, so this
// can't race with one.
export async function cancelAppointmentReminder(appointment: AppointmentRef) {
  try {
    const Notifications = await loadNotifications();

    await Notifications?.cancelScheduledNotificationAsync(appointmentReminderId(appointment));
  } catch (error) {
    reportError(error, { action: 'cancelAppointmentReminder' });
  }
}

// Brings the scheduled reminders in line with the saved state (`planAppointmentReminders`). Called when that state
// changes and on each return to the app (`AppointmentReminders`), and by appointment pushes, also headless. Safe to
// call often: one rebuild runs at a time, with the latest state.
export const rebuildAppointmentReminders = () => rebuild(store.getState());

// After accepting, requesting or creating one, so its reminder comes on time. A grant rebuilds the reminders at once: they become
// exact only when scheduled again, and the trip to the settings screen is usually too short to count as a resume.
export async function allowExactAppointmentReminders() {
  if (await requestExactAlarmPermission()) {
    await rebuildAppointmentReminders();
  }
}
