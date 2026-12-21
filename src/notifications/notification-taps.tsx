import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Notification, NotificationResponse } from 'expo-notifications';
import { router, usePathname, useSegments } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { routes } from '@/navigation/routes';
import { refreshAppointmentsInBackground } from '@/notifications/appointment-push';
import { loadNotifications } from '@/notifications/native-modules';
import { notificationTarget, pushData } from '@/notifications/notification-target';
import { refreshTransfers } from '@/notifications/transfer-push';
import { useSession } from '@/session/use-session';
import { useAppDispatch } from '@/store/hooks';
import { phcAppointmentTargeted } from '@/store/phc-appointment-slice';
import { isCallStatus } from '@/types/chat';

const LAST_OPENED_KEY = '@patient-app:lastOpenedPush';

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
  const data = pushData(notification);
  // An alert push has its text only in `aps.alert.body` on iOS (`content.body`); a data push has it as `body` in the
  // payload (iOS) or the message's data (Android)
  const text = data && (notification.request.content.body ?? data.body);

  return typeof text === 'string' && isCallStatus(text);
}

// A push's id is its own. The app's notifications are shown again under the same identifier (an appointment's reminder
// after it moves), so the time shown tells them apart.
function tapKey({ notification: { request, date } }: NotificationResponse) {
  if (!request.identifier) {
    return undefined;
  }

  const isPush = !!request.trigger && 'type' in request.trigger && request.trigger.type === 'push';

  return isPush ? request.identifier : `${request.identifier}@${date}`;
}

// The tap that opened the app can come both as the last response and to the listener
let lastHandledKey: string | undefined;

// When Android stopped the app in the background, it starts it again with the intent it was first opened with: a
// notification tapped then comes back as a new tap, and would open its screen again each time.
async function isReplayedTap(key: string) {
  if (Platform.OS !== 'android') {
    return false;
  }

  try {
    if ((await AsyncStorage.getItem(LAST_OPENED_KEY)) === key) {
      return true;
    }

    await AsyncStorage.setItem(LAST_OPENED_KEY, key);
  } catch {
    // Opened all the same
  }

  return false;
}

export function NotificationTaps() {
  const dispatch = useAppDispatch();
  const { session, isHealthWorker } = useSession();
  const isSignedIn = !!session;
  const pathname = usePathname();
  const segments = useSegments();
  // A health worker's sign-in lands on `/`, which the tabs then redirect to Patients: a chat or appointment opened
  // before that redirect was replaced by it, so a tap that opened the app is handled once the app has landed
  const canOpen = isSignedIn && segments[0] === '(app)' && !(isHealthWorker && pathname === '/');

  useEffect(() => {
    showInForeground();
  }, []);

  useEffect(() => {
    if (!canOpen) {
      return;
    }

    // `navigate` rather than `push`: a chat or appointment already open isn't opened a second time over itself
    const open = (notification: Notification) => {
      const target = notificationTarget(notification);

      if (target?.screen === 'chat') {
        router.navigate(routes.chatRoom(target.rid));
      } else if (target?.screen === 'appointments' && isHealthWorker) {
        if (target.appointment) {
          // Targeted before the reload starts, so the tab finds it in the reloaded lists, which say where it is now
          dispatch(phcAppointmentTargeted(target.appointment));
          refreshAppointmentsInBackground();
        }

        router.navigate(routes.phcAppointments);
      } else if (target?.screen === 'appointments') {
        // One between health workers (a shared phone) could have the id of another of the patient's appointments
        router.navigate(
          target.appointment?.kind === 'patient' ? routes.appointment(target.appointment.id) : routes.appointments,
        );
      } else if (target?.screen === 'activities' && !isHealthWorker) {
        router.navigate(routes.activities);
      } else if (target?.screen === 'transfers' && isHealthWorker) {
        // The tab reloads on focus, which doesn't happen when it's already open
        refreshTransfers(dispatch);
        router.navigate(routes.transfers);
      }
    };

    let subscription: { remove: () => void } | undefined;
    let isCancelled = false;

    loadNotifications().then((Notifications) => {
      if (!Notifications || isCancelled) {
        return;
      }

      const handle = async (response: NotificationResponse) => {
        // Kept by the module otherwise, and opened again at the next sign-in
        Notifications.clearLastNotificationResponse();
        const key = tapKey(response);

        if (key && key === lastHandledKey) {
          return;
        }

        lastHandledKey = key;
        // Not after a sign-out meanwhile
        if (!(key && (await isReplayedTap(key))) && !isCancelled) {
          open(response.notification);
        }
      };

      // Tapped while the app was closed (or before signing in): opened once signed in
      const last = Notifications.getLastNotificationResponse();

      if (last) {
        handle(last);
      }

      subscription = Notifications.addNotificationResponseReceivedListener(handle);
    });

    return () => {
      isCancelled = true;
      subscription?.remove();
    };
  }, [canOpen, dispatch, isHealthWorker]);

  return null;
}
