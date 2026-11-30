import { Platform } from 'react-native';

import { reportError } from '@/errors/report-error';
import i18n from '@/i18n';
import { loadNotifications } from '@/notifications/native-modules';
import { DEFAULT_NOTIFICATION_CHANNEL, ensureDefaultChannel } from '@/permissions';
import { missedCallStatus } from '@/types/chat';

export const MISSED_CALL_NOTIFICATION = 'missed-call';

type MissedCall = { messageId: string; rid: string; peerName: string; isVideo: boolean };

// One per call (its message id), so the several ways a call can end up missed show it once
export async function showMissedCallNotification({ messageId, rid, peerName, isVideo }: MissedCall) {
  try {
    const Notifications = await loadNotifications();

    if (!Notifications) {
      return;
    }

    const status = i18n.t(missedCallStatus(isVideo));

    await ensureDefaultChannel(Notifications);
    await Notifications.scheduleNotificationAsync({
      identifier: `${MISSED_CALL_NOTIFICATION}-${messageId}`,
      content: {
        title: peerName || status,
        body: status,
        data: { type: MISSED_CALL_NOTIFICATION, rid },
      },
      trigger: Platform.OS === 'android' ? { channelId: DEFAULT_NOTIFICATION_CHANNEL } : null,
    });
  } catch (error) {
    reportError(error, { action: 'showMissedCallNotification' });
  }
}

export async function dismissMissedCallNotifications(rid: string) {
  try {
    const Notifications = await loadNotifications();
    const presented = (await Notifications?.getPresentedNotificationsAsync()) ?? [];

    await Promise.all(
      presented
        .filter(({ request }) => {
          const data = request.content.data as { type?: string; rid?: string } | undefined;

          return data?.type === MISSED_CALL_NOTIFICATION && data.rid === rid;
        })
        .map(({ request }) => Notifications?.dismissNotificationAsync(request.identifier)),
    );
  } catch {
    // Left in the shade; harmless
  }
}
