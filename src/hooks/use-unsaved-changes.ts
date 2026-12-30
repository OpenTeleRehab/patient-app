import { usePreventRemove } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { confirm } from '@/confirm';

type UnsavedChangesDialog = {
  title: string;
  message?: string;
};

// Asks before the screen is left (header or Android back, swipe, Cancel) while it has unsaved changes. Returns `leave`,
// which navigates without asking, for once they're saved.
export function useUnsavedChanges(hasChanges: boolean, { title, message }: UnsavedChangesDialog) {
  const { t } = useTranslation();
  const [canLeave, setCanLeave] = useState(false);

  const allowRemoval = usePreventRemove(hasChanges && !canLeave, async ({ repeat }) => {
    const discard = await confirm({
      title,
      message: message ?? t('common.unsaved_changes.message'),
      confirmText: t('common.ok'),
      destructive: true,
      cancelText: t('common.cancel'),
    });

    if (discard) {
      setCanLeave(true);
      repeat();
    }
  });

  return (navigate: () => void) => {
    setCanLeave(true);
    // The state only applies on the next render, after `navigate` has run
    allowRemoval();
    navigate();
  };
}
