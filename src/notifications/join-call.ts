import { Platform } from 'react-native';

import { reportError } from '@/errors/report-error';
import i18n from '@/i18n';
import { loadNotifications } from '@/notifications/native-modules';
import { DEFAULT_NOTIFICATION_CHANNEL, ensureDefaultChannel } from '@/permissions';

const JOIN_CALL_NOTIFICATION = 'join-call';

// iOS: a call answered on the lock screen while signed out stays on the CallKit screen, which says nothing about
// the PIN the app needs before it can join; this tells the patient to unlock and sign in while the caller still waits
export async function showJoinCallNotification({ messageId, peerName }: { messageId: string; peerName: string }) {
  try {
    const Notifications = await loadNotifications();

    if (!Notifications) {
      return;
    }

    await ensureDefaultChannel(Notifications);
    await Notifications.scheduleNotificationAsync({
      identifier: `${JOIN_CALL_NOTIFICATION}-${messageId}`,
      content: {
        title: peerName || i18n.t('call.sign_in_to_join'),
        body: i18n.t('call.sign_in_to_join'),
        data: { type: JOIN_CALL_NOTIFICATION },
      },
      trigger: Platform.OS === 'android' ? { channelId: DEFAULT_NOTIFICATION_CHANNEL } : null,
    });
  } catch (error) {
    reportError(error, { action: 'showJoinCallNotification' });
  }
}

// Once the answer is joined or dropped, the prompt is out of date
export async function dismissJoinCallNotifications() {
  try {
    const Notifications = await loadNotifications();
    const presented = (await Notifications?.getPresentedNotificationsAsync()) ?? [];

    await Promise.all(
      presented
        .filter(
          ({ request }) => (request.content.data as { type?: string } | undefined)?.type === JOIN_CALL_NOTIFICATION,
        )
        .map(({ request }) => Notifications?.dismissNotificationAsync(request.identifier)),
    );
  } catch {
    // Left in the shade; harmless
  }
}
