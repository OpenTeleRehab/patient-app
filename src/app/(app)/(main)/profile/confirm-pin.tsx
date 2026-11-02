import { zodResolver } from '@hookform/resolvers/zod';
import { router } from 'expo-router';
import { useRef } from 'react';
import { useForm, useFormState } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { OtpInputRef } from 'react-native-otp-entry';
import { z } from 'zod';

import { PinField } from '@/components/auth/pin-field';
import { PIN_LENGTH } from '@/components/auth/pin-input';
import { FormLabel } from '@/components/form-label';
import { Box } from '@/components/layout';
import { MainScreen } from '@/components/main-screen';
import { alert } from '@/confirm';
import { getErrorMessage } from '@/errors/api-error-message';
import { useLoading } from '@/hooks/use-loading';
import { routes } from '@/navigation/routes';
import { markPinConfirmed } from '@/session/pin-confirmation';
import { isCurrentPin } from '@/store/auth-thunks';
import { useAppDispatch } from '@/store/hooks';

// The cells only submit once full
const confirmPinSchema = z.object({ pin: z.string().regex(new RegExp(`^\\d{${PIN_LENGTH}}$`)) });

export default function ConfirmPinScreen() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const { track } = useLoading();
  const pinInput = useRef<OtpInputRef>(null);
  const form = useForm({
    resolver: zodResolver(confirmPinSchema),
    defaultValues: { pin: '' },
    // The error is only set on a wrong PIN; emptying the cells mustn't re-validate
    mode: 'onSubmit',
    reValidateMode: 'onSubmit',
  });
  const { errors } = useFormState({ control: form.control, name: 'pin' });

  // handleSubmit is called on fill, not during render: the callback uses the cells' ref (React Compiler rule)
  const submit = () =>
    form.handleSubmit(async ({ pin }) => {
      let matches: boolean;

      try {
        matches = await track(dispatch(isCurrentPin(pin)).unwrap());
      } catch (error) {
        await alert({ variant: 'error', title: t('pin.change'), message: getErrorMessage(error) });
        pinInput.current?.clear();
        return;
      }

      if (matches) {
        markPinConfirmed();
        router.replace(routes.changePin);
        return;
      }

      // Red cells while the dialog is open, then emptied to try again
      form.setError('pin', { type: 'wrongPin' });
      await alert({ variant: 'error', title: t('pin.change'), message: t('error.message.pin.confirmed') });
      form.clearErrors('pin');
      pinInput.current?.clear();
      pinInput.current?.focus();
    })();

  return (
    <MainScreen centered title={t('pin.confirmation')} onBack={() => router.back()}>
      <Box marginBottom={32} marginTop={20}>
        <FormLabel centered bold={false}>
          {t('pin.confirmation.title')}
        </FormLabel>
      </Box>
      {/* The PIN field below carries the same label */}
      <FormLabel centered hiddenFromScreenReaders>
        {t('pin.enter.number')}
      </FormLabel>
      <PinField
        ref={pinInput}
        autoFocus
        masked
        accessibilityLabel={t('pin.enter.number')}
        control={form.control}
        hasError={errors.pin?.type === 'wrongPin'}
        name="pin"
        onFilled={submit}
      />
    </MainScreen>
  );
}
