import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { NewPinForm } from '@/components/auth/new-pin-form';
import { FormLabel } from '@/components/form-label';
import { Box } from '@/components/layout';
import { MainScreen } from '@/components/main-screen';
import { alert, confirm } from '@/confirm';
import { isApiError } from '@/errors/api-error-message';
import { useLoading } from '@/hooks/use-loading';
import { routes } from '@/navigation/routes';
import { clearPinConfirmation, isPinConfirmed } from '@/session/pin-confirmation';
import { changePin, isCurrentPin } from '@/store/auth-thunks';
import { useAppDispatch } from '@/store/hooks';

// Patients change the PIN on the server (a new token comes back); health workers' PIN is only on the device
export default function ChangePinScreen() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const { track } = useLoading();
  // Checked when the screen opens, not on every render: running out while the new PIN is typed mustn't throw the
  // user out mid-entry. Saving checks it again.
  const [isAllowed] = useState(isPinConfirmed);

  if (!isAllowed) {
    return <Redirect href={routes.confirmPin} />;
  }

  const backToProfile = () => {
    clearPinConfirmation();
    router.dismissTo(routes.profile);
  };

  const save = async (pin: string): Promise<boolean> => {
    // Confirmed too long ago (the screen stayed open): confirm the current PIN again first
    if (!isPinConfirmed()) {
      router.replace(routes.confirmPin);
      return false;
    }

    let isSamePin = false;

    try {
      isSamePin = await track(dispatch(isCurrentPin(pin)).unwrap());
    } catch {
      // Only possible for a patient without a PIN on the device whose server check failed: the change goes ahead
      // (and meets the same network error, with Retry or Cancel)
    }

    if (isSamePin) {
      await alert({
        variant: 'error',
        title: t('pin.change'),
        message: t('error.message.pin.same_as_old'),
      });

      return false;
    }

    try {
      await track(dispatch(changePin(pin)).unwrap());
    } catch (error) {
      if (isApiError(error) && error.kind === 'network') {
        // Retry or Cancel: offline, a Retry-only dialog came back endlessly
        const retry = await confirm({
          variant: 'error',
          icon: 'wifi-off',
          title: t('pin.change'),
          message: t('error.message.network.error'),
          confirmText: t('common.retry'),
          cancelText: t('common.cancel'),
        });

        return retry ? save(pin) : false;
      }

      await alert({ variant: 'error', title: t('pin.change'), message: t('error.message.internal.server') });
      return false;
    }

    await alert({ variant: 'success', title: t('pin.change'), message: t('success.message.pin.setup') });
    backToProfile();
    return true;
  };

  return (
    <MainScreen centered title={t('pin.change')} onBack={backToProfile}>
      <Box marginBottom={32} marginTop={20}>
        <FormLabel centered bold={false}>
          {t('pin.setup.title')}
        </FormLabel>
      </Box>
      <NewPinForm dialogTitle={t('pin.change')} onSubmit={save} />
    </MainScreen>
  );
}
