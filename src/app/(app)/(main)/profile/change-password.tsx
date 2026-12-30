import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@rneui/themed';
import { router } from 'expo-router';
import { useForm, useFormState } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';

import { Box, Stack } from '@/components/layout';
import { MainScreen } from '@/components/main-screen';
import { PasswordField } from '@/components/password-field';
import { alert } from '@/confirm';
import { getErrorMessage, isRejectedByServer } from '@/errors/api-error-message';
import { useLoading } from '@/hooks/use-loading';
import { useUnsavedChanges } from '@/hooks/use-unsaved-changes';
import { useCanSync } from '@/session/use-session';
import { changePassword } from '@/store/auth-thunks';
import { useAppDispatch } from '@/store/hooks';
import { toast } from '@/toast';

const changePasswordSchema = z
  .object({
    current_password: z.string().min(1, 'error.message.required'),
    new_password: z.string().min(1, 'error.message.required'),
    confirm_new_password: z.string().min(1, 'error.message.required'),
  })
  .refine((values) => values.confirm_new_password === values.new_password, {
    path: ['confirm_new_password'],
    message: 'error.message.password.not_match',
  })
  .refine((values) => values.new_password !== values.current_password, {
    path: ['new_password'],
    message: 'error.message.password.same_as_old',
  });

// The new password is also saved for the next login
export default function ChangePasswordScreen() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const { track } = useLoading();
  const canSync = useCanSync();
  const form = useForm({
    resolver: zodResolver(changePasswordSchema),
    mode: 'onTouched',
    defaultValues: { current_password: '', new_password: '', confirm_new_password: '' },
  });

  const { isDirty } = useFormState({ control: form.control });
  const leave = useUnsavedChanges(isDirty, { title: t('password.change') });

  const submit = form.handleSubmit(async (values) => {
    try {
      await track(dispatch(changePassword(values)).unwrap());
    } catch (error) {
      // Turned down: most likely a wrong current password
      await alert({
        variant: 'error',
        title: t('password.change'),
        message: isRejectedByServer(error) ? t('error.message.password.changed') : getErrorMessage(error),
      });

      return;
    }

    toast.success(t('success.message.password.changed'));
    leave(() => router.back());
  });

  return (
    <MainScreen title={t('password.change')} onBack={() => router.back()}>
      <PasswordField
        control={form.control}
        label={t('password.current')}
        name="current_password"
        placeholder={t('password.current.placeholder')}
      />
      <PasswordField
        autoComplete="new-password"
        control={form.control}
        label={t('password.new')}
        name="new_password"
        placeholder={t('password.new.placeholder')}
        textContentType="newPassword"
      />
      <PasswordField
        autoComplete="new-password"
        control={form.control}
        label={t('password.confirm_new')}
        name="confirm_new_password"
        placeholder={t('password.confirm_new.placeholder')}
        returnKeyType="done"
        textContentType="newPassword"
        onSubmitEditing={() => submit()}
      />

      <Box marginTop={20}>
        <Stack space={10}>
          <Button disabled={!canSync || !isDirty} title={t('password.change')} onPress={() => submit()} />
          <Button title={t('common.cancel')} type="outline" onPress={() => router.back()} />
        </Stack>
      </Box>
    </MainScreen>
  );
}
