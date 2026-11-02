import { Redirect, router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { AuthScreen } from '@/components/auth/auth-screen';
import { NewPinForm } from '@/components/auth/new-pin-form';
import { FormLabel } from '@/components/form-label';
import { Box } from '@/components/layout';
import { alert, confirm } from '@/confirm';
import { getErrorMessage, isApiError } from '@/errors/api-error-message';
import { reportError } from '@/errors/report-error';
import { useLoading } from '@/hooks/use-loading';
import { routes } from '@/navigation/routes';
import { completeRegistration, finishRegistration } from '@/store/auth-thunks';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { selectRegistration } from '@/store/register-slice';

export default function SetupPinScreen() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const { track } = useLoading();
  const registration = useAppSelector(selectRegistration);

  if (!registration) {
    return <Redirect href={routes.register} />;
  }

  const register = async (pin: string): Promise<boolean> => {
    try {
      const session = await track(dispatch(completeRegistration(pin)).unwrap());

      // After track() hides the loading overlay, since dialogs can't appear over it. Signing in (the root layout then
      // switches to the app) waits until it's closed, so it shows here rather than over the app.
      await alert({ variant: 'success', title: t('pin.setup.number'), message: t('success.message.pin.setup') });
      dispatch(finishRegistration(session));
      return true;
    } catch (error) {
      if (isApiError(error) && error.kind === 'network') {
        // Retry or Cancel: offline, a Retry-only dialog came back endlessly
        const retry = await confirm({
          variant: 'error',
          icon: 'wifi-off',
          title: t('pin.setup.number'),
          message: t('error.message.network.error'),
          confirmText: t('common.retry'),
          cancelText: t('common.cancel'),
        });

        return retry ? register(pin) : false;
      }

      if (!isApiError(error)) {
        reportError(error, { screen: 'setup-pin' });
      }

      await alert({ variant: 'error', title: t('pin.setup.number'), message: getErrorMessage(error) });
      return false;
    }
  };

  return (
    <AuthScreen centered title={t('pin.setup.number')} onBack={() => router.back()}>
      <Box marginBottom={32} marginTop={20}>
        <FormLabel centered bold={false}>
          {t('pin.setup.title')}
        </FormLabel>
      </Box>

      <NewPinForm dialogTitle={t('pin.setup.number')} onSubmit={register} />
    </AuthScreen>
  );
}
