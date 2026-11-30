import { zodResolver } from '@hookform/resolvers/zod';
import { Text } from '@rneui/themed';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { Fragment, useEffect, useRef } from 'react';
import { useForm, useFormState } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import type { OtpInputRef } from 'react-native-otp-entry';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { z } from 'zod';

import { AuthScreen } from '@/components/auth/auth-screen';
import { PinField } from '@/components/auth/pin-field';
import { PIN_LENGTH } from '@/components/auth/pin-input';
import { PendingCallNotice } from '@/components/call/pending-call-notice';
import { FormLabel } from '@/components/form-label';
import { HelpContacts } from '@/components/help-contacts';
import { Box, Stack } from '@/components/layout';
import { LinkText } from '@/components/link-text';
import { alert } from '@/confirm';
import { useLoading } from '@/hooks/use-loading';
import { routes } from '@/navigation/routes';
import { showAccountUnavailable } from '@/session/account-unavailable';
import { selectAccount } from '@/store/account-slice';
import { signInWithPin } from '@/store/auth-thunks';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { registrationCleared } from '@/store/register-slice';
import { selectProfile } from '@/store/user-slice';
import { makeStyles } from '@/theme/make-styles';
import { toast } from '@/toast';
import { formatPhoneNumber } from '@/utils/format-phone-number';

// The cells only submit once full, so this holds; the errors that matter come from the server (setError)
const pinSchema = z.object({ pin: z.string().regex(new RegExp(`^\\d{${PIN_LENGTH}}$`), 'wrong.pin') });

// Why a sign-in failed: only a wrong PIN turns the cells red; when the server can't be reached the PIN may be right
type PinErrorType = 'wrongPin' | 'unreachable';

// The app's name for the logo images; a brand, so not translated
const APP_NAME = 'OpenTeleRehab';

export default function LoginScreen() {
  const { t } = useTranslation();
  const styles = useStyles();
  const dispatch = useAppDispatch();
  const { track } = useLoading();
  const insets = useSafeAreaInsets();
  const { registerAs, phone, dialCode, email } = useAppSelector(selectAccount);
  const profile = useAppSelector(selectProfile);
  const pinInput = useRef<OtpInputRef>(null);
  const pinForm = useForm({
    resolver: zodResolver(pinSchema),
    defaultValues: { pin: '' },
    // Errors come from the server (setError); emptying the cells mustn't re-validate
    mode: 'onSubmit',
    reValidateMode: 'onSubmit',
  });
  const { errors } = useFormState({ control: pinForm.control, name: 'pin' });
  const pinError = errors.pin;

  // Coming back here abandons a registration that was started
  useEffect(() => {
    dispatch(registrationCleared());
  }, [dispatch]);

  const startOver = () => {
    pinInput.current?.clear();
    pinInput.current?.focus();
  };

  // The cells are red (for a wrong PIN) while the dialog is open, then emptied to try again
  const failLogin = async (type: PinErrorType, messageKey: string) => {
    pinForm.setError('pin', { type, message: messageKey });
    await alert({ variant: 'error', title: t('common.login.fail'), message: t(messageKey) });
    pinForm.clearErrors('pin');
    startOver();
  };

  // handleSubmit is called on fill, not during render: the callback uses the cells' ref (React Compiler rule)
  const submitPin = () =>
    pinForm.handleSubmit(async ({ pin }) => {
      const outcome = await track(dispatch(signInWithPin(pin)).unwrap());

      // signedIn / termsRequired / offline: the root and auth layouts move on to the app or the terms
      if (outcome === 'offline') {
        toast.info(t('common.offline'));
      } else if (outcome === 'wrongPin') {
        await failLogin('wrongPin', 'wrong.pin');
      } else if (outcome === 'rejected') {
        await showAccountUnavailable();
        startOver();
      } else if (outcome === 'unreachable') {
        await failLogin('unreachable', 'error.message.network.error');
      }
    })();

  const isKidTheme = !!profile?.kid_theme;

  return (
    <AuthScreen
      centered
      banner={
        <View style={[{ paddingTop: insets.top }, !isKidTheme && styles.banner]}>
          {isKidTheme ? (
            <Image
              accessible
              accessibilityLabel={APP_NAME}
              accessibilityRole="image"
              source={require('@/assets/images/auth/quacker-pincode.png')}
              style={styles.kidLogo}
            />
          ) : (
            <Image
              accessible
              accessibilityLabel={APP_NAME}
              accessibilityRole="image"
              contentFit="contain"
              source={require('@/assets/images/auth/logo-white.png')}
              style={styles.logo}
            />
          )}
        </View>
      }
    >
      <PendingCallNotice />
      {registerAs ? (
        <Box marginTop={20}>
          {/* The screen's heading: Login has a logo banner instead of a titled header */}
          <FormLabel centered heading>
            {t('pin.enter.number')}
          </FormLabel>
          <PinField
            ref={pinInput}
            autoFocus
            masked
            accessibilityLabel={t('pin.enter.number')}
            control={pinForm.control}
            hasError={pinError?.type === 'wrongPin'}
            name="pin"
            onFilled={submitPin}
          />
        </Box>
      ) : null}

      <Box marginTop={10}>
        <LinkText label={t('pin.forget')} onPress={() => router.push(routes.register)} />
      </Box>

      {registerAs === 'phc_worker' && (
        <>
          <Stack alignX="center" marginTop={30} space={20}>
            <Text accessibilityLabel={`${t('common.email')}, ${email}`} style={styles.leadText}>
              {email}
            </Text>
            <LinkText label={t('phone.login.other.email')} onPress={() => router.push(routes.register)} />
          </Stack>
        </>
      )}

      {registerAs === 'patient' && (
        <>
          <Stack alignX="center" marginTop={30} space={20}>
            <Text
              accessibilityLabel={`${t('common.phone')}, ${formatPhoneNumber(dialCode, phone)}`}
              style={styles.leadText}
            >
              {formatPhoneNumber(dialCode, phone)}
            </Text>
            <LinkText label={t('phone.login.other.number')} onPress={() => router.push(routes.register)} />
          </Stack>
        </>
      )}

      <HelpContacts userType={registerAs} />
    </AuthScreen>
  );
}

const useStyles = makeStyles((theme) => ({
  banner: {
    backgroundColor: theme.colors.primary,
  },
  logo: {
    alignSelf: 'center',
    height: 75,
    marginBottom: 30,
    marginTop: 20,
    width: 280,
  },
  kidLogo: {
    alignSelf: 'center',
    height: 186,
    marginTop: 20,
    width: 300,
  },
  leadText: {
    color: theme.colors.text,
    fontSize: 18,
    textAlign: 'center',
  },
}));
