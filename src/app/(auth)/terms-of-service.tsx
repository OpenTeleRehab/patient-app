import { Button, CheckBox } from '@rneui/themed';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { AuthScreen } from '@/components/auth/auth-screen';
import { Stack } from '@/components/layout';
import { LinkText } from '@/components/link-text';
import { getErrorMessage } from '@/errors/api-error-message';
import { useLoading } from '@/hooks/use-loading';
import { routes } from '@/navigation/routes';
import { acceptLatestTerms } from '@/store/auth-thunks';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { selectIsTermsAcceptanceRequired, signedOut } from '@/store/session-slice';
import { toast } from '@/toast';

// Two flows land here: registration (accepting continues to the PIN setup, which records the accepted versions)
// and a login held back because newer terms were published (accepting them completes the login).
export default function TermsOfServiceScreen() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const { track } = useLoading();
  const isLoginPending = useAppSelector(selectIsTermsAcceptanceRequired);
  const [acceptsTerms, setAcceptsTerms] = useState(false);
  const [acceptsPolicy, setAcceptsPolicy] = useState(false);
  const [isCancellingLogin, setIsCancellingLogin] = useState(false);

  // Leave only once the guard has reopened the login screen, or it would send us straight back here
  useEffect(() => {
    if (isCancellingLogin && !isLoginPending) {
      router.replace(routes.login);
    }
  }, [isCancellingLogin, isLoginPending]);

  const handleNext = async () => {
    if (!isLoginPending) {
      router.push(routes.setupPin);
      return;
    }

    try {
      // Signs in on success: the root layout then switches to the app
      await track(dispatch(acceptLatestTerms()).unwrap());
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const handleBack = () => {
    if (isLoginPending) {
      setIsCancellingLogin(true);
      dispatch(signedOut());
    } else if (router.canGoBack()) {
      router.back();
    } else {
      router.replace(routes.register);
    }
  };

  return (
    <AuthScreen title={t('term.of.service')} onBack={handleBack}>
      <CheckBox
        checked={acceptsTerms}
        title={t('term.of.service.agree')}
        onPress={() => setAcceptsTerms((accepted) => !accepted)}
      />
      <CheckBox
        checked={acceptsPolicy}
        title={t('privacy.policy.agree')}
        onPress={() => setAcceptsPolicy((accepted) => !accepted)}
      />

      <Stack marginBottom={86} marginTop={26} space={16}>
        <LinkText label={t('term.of.service.detail.link')} onPress={() => router.push(routes.termsOfServiceDetail)} />
        <LinkText label={t('privacy.policy.detail.link')} onPress={() => router.push(routes.privacyPolicyDetail)} />
      </Stack>

      <Stack space={10}>
        <Button disabled={!acceptsTerms || !acceptsPolicy} title={t('common.next')} onPress={handleNext} />
        <Button title={t('common.back')} type="clear" onPress={handleBack} />
      </Stack>
    </AuthScreen>
  );
}
