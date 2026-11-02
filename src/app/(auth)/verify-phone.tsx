import { zodResolver } from '@hookform/resolvers/zod';
import { Button, Icon, Text, useTheme } from '@rneui/themed';
import { Redirect, router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useForm, useFormState, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { OtpInputRef } from 'react-native-otp-entry';
import { z } from 'zod';

import { AuthScreen } from '@/components/auth/auth-screen';
import { PinField } from '@/components/auth/pin-field';
import { EmailField } from '@/components/email-field';
import { Box, Inline, Stack } from '@/components/layout';
import { LinkText } from '@/components/link-text';
import { alert } from '@/confirm';
import { getErrorMessage, isRejectedByServer } from '@/errors/api-error-message';
import { emailSchema } from '@/forms/schemas';
import { useLoading } from '@/hooks/use-loading';
import { getSmsAppHash, listenForCodeSms } from '@/modules/sms-retriever';
import { routes } from '@/navigation/routes';
import { startRegistration, verifyPhone } from '@/store/auth-thunks';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { selectRegistration } from '@/store/register-slice';
import { makeStyles } from '@/theme/make-styles';
import { formatPhoneNumber } from '@/utils/format-phone-number';

const emailFormSchema = z.object({ email: emailSchema });

const CODE_LENGTH = 6;

// The cells only submit once full; the real check is the server's
const codeFormSchema = z.object({
  code: z.string().regex(new RegExp(`^\\d{${CODE_LENGTH}}$`), 'error.message.incorrect.code'),
});

// Why a check failed: only a wrong code turns the cells red; when the server can't be reached it may be right
type CodeErrorType = 'wrongCode' | 'failed';
const RESEND_DELAY_SECONDS = 30;
// After this many resends the SMS probably isn't arriving: offer to send the code by email too
const RESENDS_BEFORE_EMAIL = 5;

export default function VerifyPhoneScreen() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const styles = useStyles();
  const dispatch = useAppDispatch();
  const { track } = useLoading();
  const registration = useAppSelector(selectRegistration);
  const codeForm = useForm({
    resolver: zodResolver(codeFormSchema),
    defaultValues: { code: '' },
    // Errors come from the server and stay until the code is edited (cleared in onChange below)
    mode: 'onSubmit',
    reValidateMode: 'onSubmit',
  });
  const code = useWatch({ control: codeForm.control, name: 'code' });
  const { errors: codeErrors, isSubmitting: isVerifying } = useFormState({ control: codeForm.control });
  const codeError = codeErrors.code;
  const [secondsLeft, setSecondsLeft] = useState(RESEND_DELAY_SECONDS);
  const [resendCount, setResendCount] = useState(0);
  const emailForm = useForm({
    resolver: zodResolver(emailFormSchema),
    mode: 'onTouched',
    defaultValues: { email: '' },
  });

  // Appears once the countdown after the 5th resend ends, then stays (disabled during later countdowns)
  const showsEmail = resendCount > RESENDS_BEFORE_EMAIL || (resendCount === RESENDS_BEFORE_EMAIL && secondsLeft === 0);

  // Android: the code SMS is read as it arrives (SMS Retriever API) and put in the cells, which submits it like
  // a typed code. iOS offers it above the keyboard instead (`isOneTimeCode`).
  const codeCells = useRef<OtpInputRef>(null);

  useEffect(
    () =>
      listenForCodeSms((message) => {
        const smsCode = message.match(new RegExp(`\\b\\d{${CODE_LENGTH}}\\b`))?.[0];

        if (smsCode) {
          codeCells.current?.setValue(smsCode);
        }
      }),
    [],
  );

  useEffect(() => {
    if (secondsLeft <= 0) {
      return;
    }

    const timer = setTimeout(() => setSecondsLeft((seconds) => seconds - 1), 1000);

    return () => clearTimeout(timer);
  }, [secondsLeft]);

  // Reached without a registration in progress (e.g. the app restarted): start again
  if (!registration || registration.registerAs !== 'patient') {
    return <Redirect href={routes.register} />;
  }

  // The code stays in the cells after the dialog, so it can be corrected rather than retyped; a wrong one
  // keeps them red until it's edited
  const failCode = async (type: CodeErrorType, title: string, message: string) => {
    codeForm.setError('code', { type, message });
    await alert({ variant: 'error', title, message });
  };

  const confirmCode = () => {
    if (isVerifying) {
      return;
    }

    return codeForm.handleSubmit(async (values) => {
      try {
        await track(dispatch(verifyPhone(values.code)).unwrap());
        router.push(routes.termsOfService);
      } catch (error) {
        if (isRejectedByServer(error)) {
          await failCode('wrongCode', t('error.message.incorrect.code'), t('prompt.enter.code'));
        } else {
          await failCode('failed', t('phone.verify'), getErrorMessage(error));
        }
      }
    })();
  };

  const sendCodeAgain = async (email?: string) => {
    try {
      await track(
        dispatch(
          startRegistration({
            registerAs: 'patient',
            phone: registration.phone,
            dialCode: registration.dialCode,
            countryCode: registration.countryCode,
            email,
            hash: getSmsAppHash(),
          }),
        ).unwrap(),
      );

      setResendCount((count) => count + 1);
      setSecondsLeft(RESEND_DELAY_SECONDS);
    } catch (error) {
      await alert({ variant: 'error', title: t('phone.resend.code'), message: getErrorMessage(error) });
    }
  };

  // The email field appears after a few resends; the code then also goes to that address, once it's valid
  const resendCode = () =>
    showsEmail ? emailForm.handleSubmit(({ email }) => sendCodeAgain(email))() : sendCodeAgain();

  return (
    <AuthScreen title={t('phone.verify')} onBack={() => router.back()}>
      <Stack space={10}>
        <Box marginBottom={10}>
          <Text>
            {t('phone.verify_description', {
              phone: formatPhoneNumber(registration.dialCode, registration.phone),
            })}
          </Text>
        </Box>

        <PinField
          ref={codeCells}
          autoFocus
          isOneTimeCode
          accessibilityLabel={t('enter.verify.code')}
          control={codeForm.control}
          hasError={codeError?.type === 'wrongCode'}
          length={CODE_LENGTH}
          name="code"
          onChange={() => codeForm.clearErrors('code')}
          onFilled={confirmCode}
        />

        {showsEmail ? (
          // After a few resends the SMS probably isn't arriving: the code can go to an email address too, sent
          // with the field's send icon (or the keyboard's Send key) rather than the small "Resend code" link
          <Box marginTop={10}>
            <Text style={styles.emailHint}>{t('phone.email.hint')}</Text>
            <EmailField
              control={emailForm.control}
              disabled={secondsLeft > 0}
              label={t('common.email')}
              name="email"
              placeholder={t('placeholder.email')}
              returnKeyType="send"
              rightIcon={
                <Icon
                  accessibilityLabel={t('phone.send.code.email')}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: secondsLeft > 0 }}
                  color={secondsLeft > 0 ? theme.colors.grey : theme.colors.primary}
                  containerStyle={styles.sendIcon}
                  disabled={secondsLeft > 0}
                  disabledStyle={styles.sendIconDisabled}
                  name="send"
                  size={24}
                  type="material"
                  onPress={() => resendCode()}
                />
              }
              onSubmitEditing={() => resendCode()}
            />
            {secondsLeft > 0 && (
              // Why the send icon is grey: the wait before the next code
              <Inline
                accessible
                accessibilityLabel={`${t('phone.dont.receive.code')}, ${secondsLeft}`}
                alignX="center"
                space={4}
              >
                <Text>{t('phone.dont.receive.code')}</Text>
                <Text>{secondsLeft}</Text>
              </Inline>
            )}
          </Box>
        ) : secondsLeft > 0 ? (
          // One phrase for screen readers ("I didn't receive a code, 25") rather than a bare number
          <Inline
            accessible
            accessibilityLabel={`${t('phone.dont.receive.code')}, ${secondsLeft}`}
            alignX="center"
            space={4}
          >
            <Text>{t('phone.dont.receive.code')}</Text>
            <Text>{secondsLeft}</Text>
          </Inline>
        ) : (
          <Inline alignX="center" space={4}>
            <Text>{t('phone.dont.receive.code')}</Text>
            <LinkText label={t('phone.resend.code')} onPress={resendCode} />
          </Inline>
        )}

        <Box marginTop={20}>
          <Button
            disabled={code.length !== CODE_LENGTH || isVerifying}
            title={t('common.confirm')}
            onPress={confirmCode}
          />
        </Box>
      </Stack>
    </AuthScreen>
  );
}

const useStyles = makeStyles((theme) => ({
  emailHint: {
    color: theme.colors.text,
    marginBottom: 12,
  },
  // A 44×44 touch target around the 24 px icon
  sendIcon: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    minWidth: 44,
  },
  sendIconDisabled: {
    backgroundColor: 'transparent',
  },
}));
