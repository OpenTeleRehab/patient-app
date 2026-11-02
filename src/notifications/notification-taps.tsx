import type { Notification } from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';

import { routes } from '@/navigation/routes';
import { ACTIVITY_REMINDER_NOTIFICATION } from '@/notifications/activity-reminder-scheduler';
import { APPOINTMENT_NOTIFICATION } from '@/notifications/appointment-reminder-scheduler';
import { MISSED_CALL_NOTIFICATION } from '@/notifications/missed-call';
import { loadNotifications } from '@/notifications/native-modules';
import { TREATMENT_PLAN_NOTIFICATION } from '@/notifications/treatment-plan-push';
import { useSession } from '@/session/use-session';
import { isCallStatus } from '@/types/chat';

type NotificationData = { type?: string; rid?: string };

// By default notifications only appear with the app in the background
async function showInForeground() {
  const Notifications = await loadNotifications();

  Notifications?.setNotificationHandler({
    handleNotification: async (notification) => {
      const show = !isCallStatusPush(notification);

      return { shouldShowBanner: show, shouldShowList: show, shouldPlaySound: false, shouldSetBadge: false };
    },
  });
}

// A call's chat message pushed by the server (its text is the status). The server sends ended and busy with an alert,
// which iOS shows, but with the app open the chat socket and the call screen already handle the call.
function isCallStatusPush(notification: Notification) {
  const { content, trigger } = notification.request;

  if (!trigger || !('type' in trigger) || trigger.type !== 'push') {
    return false;
  }

  // An alert push has its text only in `aps.alert.body` on iOS (`content.body`); a data push has it as `body` in the
  // payload (iOS) or the message's data (Android)
  const data = trigger.payload ?? trigger.remoteMessage?.data;
  const text = content.body ?? data?.body;

  return typeof text === 'string' && isCallStatus(text);
}

export function NotificationTaps() {
  const { session, isHealthWorker } = useSession();
  const isSignedIn = !!session;

  useEffect(() => {
    showInForeground();
  }, []);

  useEffect(() => {
    if (!isSignedIn) {
      return;
    }

    const open = (data: NotificationData | undefined) => {
      if (data?.type === MISSED_CALL_NOTIFICATION && data.rid) {
        router.push(routes.chatRoom(data.rid));
      } else if (data?.type === APPOINTMENT_NOTIFICATION) {
        router.navigate(isHealthWorker ? routes.phcAppointments : routes.appointments);
      } else if (
        (data?.type === TREATMENT_PLAN_NOTIFICATION || data?.type === ACTIVITY_REMINDER_NOTIFICATION) &&
        !isHealthWorker
      ) {
        router.navigate(routes.activities);
      }
    };

    let subscription: { remove: () => void } | undefined;
    let isCancelled = false;

    loadNotifications().then(async (Notifications) => {
      if (!Notifications || isCancelled) {
        return;
      }

      // Tapped while the app was closed (or before signing in): opened once signed in
      const last = await Notifications.getLastNotificationResponseAsync();

      if (last && !isCancelled) {
        open(last.notification.request.content.data as NotificationData);
        await Notifications.clearLastNotificationResponseAsync();
      }

      if (!isCancelled) {
        subscription = Notifications.addNotificationResponseReceivedListener((response) =>
          open(response.notification.request.content.data as NotificationData),
        );
      }
    });

    return () => {
      isCancelled = true;
      subscription?.remove();
    };
  }, [isHealthWorker, isSignedIn]);

  return null;
}
