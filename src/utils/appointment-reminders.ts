import type { AppointmentRef, AppointmentStatus } from '@/types/appointment';
import { fromUtc } from '@/utils/date';

const REMINDER_MINUTES = 10;
// Also the identifiers earlier builds gave the reminder scheduled on accepting, so those are replaced or cancelled
const IDENTIFIER_PREFIX = 'appointment-';
// Appointments between health workers: their ids overlap the patient service's
const WORKER_IDENTIFIER_PREFIX = 'worker-appointment-';

export const appointmentReminderId = ({ kind, id }: AppointmentRef) =>
  `${kind === 'worker' ? WORKER_IDENTIFIER_PREFIX : IDENTIFIER_PREFIX}${id}`;

const isAppointmentReminderId = (identifier: string) =>
  identifier.startsWith(IDENTIFIER_PREFIX) || identifier.startsWith(WORKER_IDENTIFIER_PREFIX);

// Only the patient's list is paged: a reminder of another kind is never on a later page
const isPagedReminderId = (identifier: string) => identifier.startsWith(IDENTIFIER_PREFIX);

// An invitation or a request still waiting may never happen
export const isAcceptedByBoth = ({
  therapist_status,
  patient_status,
}: {
  therapist_status: AppointmentStatus;
  patient_status: AppointmentStatus;
}) => therapist_status === 'accepted' && patient_status === 'accepted';

// What a reminder is made from: a patient's appointment, or one of a health worker's with a patient or another worker
export type ReminderAppointment = AppointmentRef & {
  // UTC `YYYY-MM-DD HH:mm:ss`
  start_date: string;
  end_date: string;
  isAccepted: boolean;
  // Who it's with, for the title
  withName: string;
};

// What's scheduled now: `startsAt` (ms) is the appointment's start, saved with each reminder
export type ScheduledReminder = { identifier: string; startsAt?: number };

// A reminder made for an appointment at a given start, recorded so one that has gone off isn't shown again
export const reminderKey = (identifier: string, startsAt: number) => `${identifier}@${startsAt}`;

export const reminderKeyStart = (key: string) => Number(key.slice(key.lastIndexOf('@') + 1));

export type PlannedReminder = { appointment: ReminderAppointment; identifier: string; startsAt: number; at: Date };

export type AppointmentReminderPlan = {
  schedule: PlannedReminder[];
  // Too late for 10 minutes before, never made for this start: shown at once
  showNow: PlannedReminder[];
  cancel: string[];
};

type PlanInput = {
  // The saved upcoming appointments: a patient's first page, or a health worker's lists (complete, `pageEnd` null)
  appointments: ReminderAppointment[];
  // Start (ms) of the page's last appointment when the server has more after it, null when it has them all. Unknown
  // (a page saved by an earlier build), the page counts as having more when it holds `pageSize` appointments.
  pageEnd?: number | null;
  pageSize: number;
  scheduled: ScheduledReminder[];
  // `reminderKey`s of the reminders made so far; without them (unreadable) nothing is shown at once
  made?: ReadonlySet<string>;
  now?: Date;
};

/**
 * Every appointment both sides accepted that hasn't started gets a reminder 10 minutes before:
 * - scheduled again on each rebuild, so a changed time or text is applied (the identifier replaces it);
 * - once that time has passed, left alone until the appointment starts: Android may still be holding it back, and
 *   cancelling it then (as opening the app at that moment did) meant it never showed. A delivered one is no longer
 *   scheduled, so nothing shows twice. Unless the appointment has moved since: a reminder made for another start would
 *   show the old time.
 * - when there was never one for its start (accepted, or moved, less than 10 minutes before it), shown at once.
 * Any other reminder is cancelled (declined, cancelled, started), except, when the patient's saved page is full, one
 * of theirs starting after its last appointment: that one may be on a later page, still accepted.
 */
export function planAppointmentReminders({
  appointments,
  pageEnd: savedPageEnd,
  pageSize,
  scheduled,
  made,
  now = new Date(),
}: PlanInput): AppointmentReminderPlan {
  const upcoming = appointments
    .filter((appointment) => appointment.isAccepted && fromUtc(appointment.start_date) > now)
    .map((appointment) => {
      const startsAt = fromUtc(appointment.start_date).getTime();

      return {
        appointment,
        identifier: appointmentReminderId(appointment),
        startsAt,
        at: new Date(startsAt - REMINDER_MINUTES * 60 * 1000),
      };
    });
  const upcomingStarts = new Map(upcoming.map(({ identifier, startsAt }) => [identifier, startsAt]));
  const pageEnd =
    savedPageEnd !== undefined
      ? (savedPageEnd ?? undefined)
      : appointments.length >= pageSize
        ? Math.max(...appointments.map(({ start_date }) => fromUtc(start_date).getTime()))
        : undefined;

  const schedule = upcoming.filter(({ at }) => at > now);
  const scheduledAgain = new Set(schedule.map(({ identifier }) => identifier));

  const isStale = ({ identifier, startsAt }: ScheduledReminder) => {
    const currentStart = upcomingStarts.get(identifier);

    if (currentStart !== undefined) {
      // Replaced when scheduled again. One without `startsAt` (earlier builds) can't be compared, so it's kept.
      return !scheduledAgain.has(identifier) && startsAt !== undefined && startsAt !== currentStart;
    }

    return !isPagedReminderId(identifier) || pageEnd === undefined || !(startsAt !== undefined && startsAt > pageEnd);
  };

  const ownScheduled = scheduled.filter(({ identifier }) => isAppointmentReminderId(identifier));
  const cancel = ownScheduled.filter(isStale).map(({ identifier }) => identifier);
  const kept = new Set(ownScheduled.filter((reminder) => !isStale(reminder)).map(({ identifier }) => identifier));

  const showNow = made
    ? upcoming.filter(
        ({ identifier, startsAt, at }) =>
          at <= now && !kept.has(identifier) && !made.has(reminderKey(identifier, startsAt)),
      )
    : [];

  return { schedule, showNow, cancel };
}
