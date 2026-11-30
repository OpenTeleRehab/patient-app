import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@rneui/themed';
import { router, useLocalSearchParams } from 'expo-router';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';

import { AuthScreen } from '@/components/auth/auth-screen';
import { EmailField } from '@/components/email-field';
import { alert } from '@/confirm';
import { getErrorMessage } from '@/errors/api-error-message';
import { emailSchema } from '@/forms/schemas';
import { useForgotPasswordMutation } from '@/store/api/user-api';

const forgotPasswordSchema = z.object({ email: emailSchema });

export default function ForgotPasswordScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ email?: string }>();
  const form = useForm({
    resolver: zodResolver(forgotPasswordSchema),
    mode: 'onTouched',
    defaultValues: { email: params.email ?? '' },
  });
  const [forgotPassword] = useForgotPasswordMutation();

  const submit = form.handleSubmit(async ({ email }) => {
    try {
      await forgotPassword({ email }).unwrap();
      await alert({
        variant: 'success',
        icon: 'mark-email-read',
        title: t('common.check_your_email'),
        message: t('common.check_email_description'),
      });

      router.back();
    } catch (failure) {
      await alert({ variant: 'error', title: t('common.forgot_password'), message: getErrorMessage(failure) });
    }
  });

  return (
    <AuthScreen title={t('common.forgot_password')} onBack={() => router.back()}>
      <EmailField
        control={form.control}
        label={t('register.email.label')}
        name="email"
        placeholder={t('register.email.placeholder')}
        returnKeyType="send"
        onSubmitEditing={() => submit()}
      />
      <Button title={t('common.submit')} onPress={() => submit()} />
    </AuthScreen>
  );
}
