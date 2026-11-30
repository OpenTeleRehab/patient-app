import { formatLocalIsoDate } from '@/store/api/date-params';

const ACTIVITY_REMINDER_HOUR = 7;
// Rebuilt whenever the plan changes and on each start or return to the app, so this only has to cover a stretch
// without opening it (iOS keeps at most 64 scheduled notifications)
const ACTIVITY_REMINDER_DAYS = 14;

// Activities to remind of, by day (`YYYY-MM-DD`, the plan's dates). Today counts only what's left to do.
export type ActivitiesByDay = Record<string, number>;

export type ActivityReminder = { day: string; count: number; at: Date };

export function activityReminders(activitiesByDay: ActivitiesByDay, now: Date = new Date()): ActivityReminder[] {
  const reminders: ActivityReminder[] = [];

  for (let offset = 0; offset < ACTIVITY_REMINDER_DAYS; offset += 1) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, ACTIVITY_REMINDER_HOUR);
    const day = formatLocalIsoDate(at);
    const count = activitiesByDay[day] ?? 0;

    if (count > 0 && at > now) {
      reminders.push({ day, count, at });
    }
  }

  return reminders;
}

// After the exact alarm dialog was refused, it's asked again only after this long
const EXACT_ALARM_ASK_AGAIN_DAYS = 30;

// `declinedAt`: ISO time of the last refusal, if any
export function isExactAlarmAskDue(declinedAt: string | null, now: Date = new Date()) {
  const declined = declinedAt ? Date.parse(declinedAt) : NaN;

  return Number.isNaN(declined) || now.getTime() - declined >= EXACT_ALARM_ASK_AGAIN_DAYS * 24 * 60 * 60 * 1000;
}
