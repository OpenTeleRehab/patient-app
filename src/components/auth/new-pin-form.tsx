import { zodResolver } from '@hookform/resolvers/zod';
import { useRef } from 'react';
import { type FieldErrors, useForm, useFormState, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { OtpInputRef } from 'react-native-otp-entry';
import { z } from 'zod';

import { PinField } from '@/components/auth/pin-field';
import { PIN_LENGTH } from '@/components/auth/pin-input';
import { FormLabel } from '@/components/form-label';
import { Box, Stack } from '@/components/layout';
import { alert } from '@/confirm';

const pinPattern = new RegExp(`^\\d{${PIN_LENGTH}}$`);

// The cells only submit once both are full, so the real check is that the two PINs match
const newPinSchema = z
  .object({
    pin: z.string().regex(pinPattern, 'error.message.pin.setup.not.match'),
    confirmation: z.string(),
  })
  .refine((values) => values.confirmation === values.pin, {
    path: ['confirmation'],
    message: 'error.message.pin.setup.not.match',
  });

type NewPinFormProps = {
  dialogTitle: string;
  // Resolves false when saving failed, to empty the cells and try again
  onSubmit: (pin: string) => Promise<boolean>;
};

export function NewPinForm({ dialogTitle, onSubmit }: NewPinFormProps) {
  const { t } = useTranslation();
  const pinInput = useRef<OtpInputRef>(null);
  const confirmInput = useRef<OtpInputRef>(null);
  const form = useForm({
    resolver: zodResolver(newPinSchema),
    defaultValues: { pin: '', confirmation: '' },
    // Only checked when the confirmation is filled; emptying the cells mustn't re-validate
    mode: 'onSubmit',
    reValidateMode: 'onSubmit',
  });
  const pin = useWatch({ control: form.control, name: 'pin' });
  const { errors } = useFormState({ control: form.control });
  const mismatch = errors.confirmation?.message ?? errors.pin?.message;

  const startOver = () => {
    pinInput.current?.clear();
    confirmInput.current?.clear();
    pinInput.current?.focus();
  };

  const handleMismatch = async (fieldErrors: FieldErrors<z.input<typeof newPinSchema>>) => {
    const messageKey = fieldErrors.confirmation?.message ?? fieldErrors.pin?.message;

    await alert({ variant: 'error', title: dialogTitle, message: messageKey && t(messageKey) });
    form.clearErrors();
    startOver();
  };

  // handleSubmit is called on fill, not during render: the callbacks use the cells' refs (React Compiler rule)
  const save = () =>
    form.handleSubmit(async (values) => {
      if (!(await onSubmit(values.pin))) {
        startOver();
      }
    }, handleMismatch)();

  return (
    <Stack space={20}>
      <Box>
        {/* The PIN fields below say the same in their labels */}
        <FormLabel centered hiddenFromScreenReaders>
          {t('pin.new.number')}
        </FormLabel>
        <PinField
          ref={pinInput}
          autoFocus
          masked
          accessibilityLabel={t('enter.pin.new.number')}
          control={form.control}
          hasError={!!mismatch}
          name="pin"
          onChange={(value) => {
            if (value.length < PIN_LENGTH) {
              confirmInput.current?.clear();
            }
          }}
          onFilled={() => confirmInput.current?.focus()}
        />
      </Box>

      <Box>
        <FormLabel centered hiddenFromScreenReaders>
          {t('pin.confirm.number')}
        </FormLabel>
        <PinField
          ref={confirmInput}
          masked
          accessibilityLabel={t('enter.pin.confirm.number')}
          control={form.control}
          hasError={!!mismatch}
          name="confirmation"
          onFilled={save}
          // Confirmation only applies to a completed first PIN
          onFocus={() => pin.length < PIN_LENGTH && pinInput.current?.focus()}
        />
      </Box>
    </Stack>
  );
}
