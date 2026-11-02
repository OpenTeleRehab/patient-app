import { alert } from '@/confirm';
import i18n from '@/i18n';

// Worded for every refusal: the app can't tell a deactivated account from a deleted one or a changed password
export const showAccountUnavailable = () =>
  alert({
    variant: 'error',
    title: i18n.t('user.account_unavailable'),
    message: i18n.t('user.account_unavailable_message'),
  });

let waitForFreeScreen = () => Promise.resolve();
let isWaiting = false;

export function setAccountDialogWait(wait: () => Promise<void>) {
  waitForFreeScreen = wait;
}

export async function showAccountUnavailableWhenFree() {
  if (isWaiting) {
    return;
  }

  isWaiting = true;

  try {
    await waitForFreeScreen();
  } finally {
    isWaiting = false;
  }

  await showAccountUnavailable();
}
