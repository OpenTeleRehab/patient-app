import { useEffect } from 'react';

import { requestNotificationPermission } from './index';

// Asked at start-up, not after sign-in: reminders, missed calls and the call screen only reach users who allowed
// them. The system prompt only appears while the answer is still open.
export function NotificationPermissionRequest() {
  useEffect(() => {
    requestNotificationPermission();
  }, []);

  return null;
}
