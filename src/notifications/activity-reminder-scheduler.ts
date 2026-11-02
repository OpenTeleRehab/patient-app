import { reportError } from '@/errors/report-error';
import i18n from '@/i18n';
import { latestRun } from '@/notifications/latest-run';
import { loadNotifications } from '@/notifications/native-modules';
import { DEFAULT_NOTIFICATION_CHANNEL, ensureDefaultChannel } from '@/permissions';
import { type ActivitiesByDay, activityReminders } from '@/utils/reminders';

export const ACTIVITY_REMINDER_NOTIFICATION = 'activity-reminder';

const IDENTIFIER_PREFIX = 'activity-reminder-';

// `null` cancels them all
const rebuild = latestRun(async (activitiesByDay: ActivitiesByDay | null) => {
  try {
    const Notifications = await loadNotifications();

    if (!Notifications) {
      return;
    }

    const scheduled = await Notifications.getAllScheduledNotificationsAsync();

    await Promise.all(
      scheduled
        .filter(({ identifier }) => identifier.startsWith(IDENTIFIER_PREFIX))
        .map(({ identifier }) => Notifications.cancelScheduledNotificationAsync(identifier)),
    );

    if (!activitiesByDay) {
      return;
    }

    await ensureDefaultChannel(Notifications);
    for (const { day, count, at } of activityReminders(activitiesByDay)) {
      await Notifications.scheduleNotificationAsync({
        identifier: `${IDENTIFIER_PREFIX}${day}`,
        content: {
          title: i18n.t('tab.activities'),
          body: i18n.t('activity.reminder.message', { number: count }),
          data: { type: ACTIVITY_REMINDER_NOTIFICATION },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: at,
          channelId: DEFAULT_NOTIFICATION_CHANNEL,
        },
      });
    }
  } catch (error) {
    reportError(error, { action: activitiesByDay ? 'scheduleActivityReminders' : 'cancelActivityReminders' });
  }
});

export const scheduleActivityReminders = (activitiesByDay: ActivitiesByDay) => rebuild(activitiesByDay);

export const cancelActivityReminders = () => rebuild(null);
