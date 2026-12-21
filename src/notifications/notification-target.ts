import type { Notification } from 'expo-notifications';

import { ACTIVITY_REMINDER_NOTIFICATION } from '@/notifications/activity-reminder-scheduler';
import { APPOINTMENT_NOTIFICATION } from '@/notifications/appointment-reminder-scheduler';
import { MISSED_CALL_NOTIFICATION } from '@/notifications/missed-call';
import { TRANSFER_EVENT } from '@/notifications/transfer-push';
import { TREATMENT_PLAN_NOTIFICATION } from '@/notifications/treatment-plan-push';
import type { AppointmentRef } from '@/types/appointment';

// `event_type` of a chat message's push, which the system shows itself; calls have none
const CHAT_MESSAGE_EVENT = 'chat_message';

// What tapping a notification opens
type NotificationTarget =
  | { screen: 'chat'; rid: string }
  | { screen: 'appointments'; appointment?: AppointmentRef }
  | { screen: 'activities' }
  | { screen: 'transfers' };

// A server push's own data. With the app open on Android it's in the remote message; iOS only has it in the payload
// (`content.data` is empty there).
export function pushData({ request: { trigger } }: Notification): Record<string, unknown> | undefined {
  if (!trigger || !('type' in trigger) || trigger.type !== 'push') {
    return undefined;
  }

  return trigger.payload ?? trigger.remoteMessage?.data ?? {};
}

export function notificationTarget(notification: Notification): NotificationTarget | undefined {
  // Android has the data of a push tapped from the background in `content.data`, as a notification made by the app
  const data: Record<string, unknown> = { ...notification.request.content.data, ...pushData(notification) };
  const { type, event_type, rid, appointmentId, appointmentKind } = data;

  if (type === MISSED_CALL_NOTIFICATION || event_type === CHAT_MESSAGE_EVENT) {
    return typeof rid === 'string' && rid ? { screen: 'chat', rid } : undefined;
  }

  if (type === APPOINTMENT_NOTIFICATION) {
    const id = Number(appointmentId);
    const isKnown = id > 0 && (appointmentKind === 'patient' || appointmentKind === 'worker');

    return { screen: 'appointments', appointment: isKnown ? { kind: appointmentKind, id } : undefined };
  }

  if (type === TREATMENT_PLAN_NOTIFICATION || type === ACTIVITY_REMINDER_NOTIFICATION) {
    return { screen: 'activities' };
  }

  if (event_type === TRANSFER_EVENT) {
    return { screen: 'transfers' };
  }

  return undefined;
}
