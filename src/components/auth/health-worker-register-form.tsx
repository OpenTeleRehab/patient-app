import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@rneui/themed';
import { router } from 'expo-router';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Keyboard } from 'react-native';
import { z } from 'zod';

import { showRegisterError } from '@/components/auth/register-error';
import { EmailField } from '@/components/email-field';
import { Box } from '@/components/layout';
import { LinkText } from '@/components/link-text';
import { PasswordField } from '@/components/password-field';
import { emailSchema, passwordSchema } from '@/forms/schemas';
import { useLoading } from '@/hooks/use-loading';
import { routes } from '@/navigation/routes';
import { startRegistration } from '@/store/auth-thunks';
import { useAppDispatch } from '@/store/hooks';

const healthWorkerSchema = z.object({ email: emailSchema, password: passwordSchema });

export function HealthWorkerRegisterForm() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const { track } = useLoading();

  const form = useForm({
    resolver: zodResolver(healthWorkerSchema),
    mode: 'onTouched',
    defaultValues: { email: '', password: '' },
  });
  const [email, password] = useWatch({ control: form.control, name: ['email', 'password'] });

  const register = form.handleSubmit(async (values) => {
    // Closed before the loading overlay and any error dialog, so neither opens while it slides down
    Keyboard.dismiss();
    try {
      await track(dispatch(startRegistration({ registerAs: 'phc_worker', ...values })).unwrap());
      router.push(routes.termsOfService);
    } catch (error) {
      await showRegisterError(error, t('error.message.register'), 'phc_worker');
    }
  });

  return (
    <>
      <Box>
        <EmailField
          control={form.control}
          label={t('register.email.label')}
          name="email"
          placeholder={t('register.email.placeholder')}
        />
        <PasswordField
          control={form.control}
          label={t('register.password.label')}
          name="password"
          placeholder={t('register.password.placeholder')}
        />
        <LinkText
          bold
          label={t('common.forgot_password_button')}
          onPress={() => router.push(routes.forgotPassword(email.trim()))}
        />
      </Box>

      <Box marginTop={10}>
        <Button disabled={!email.trim() || !password} title={t('common.next')} onPress={() => register()} />
      </Box>
    </>
  );
}
