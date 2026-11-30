import { Text } from '@rneui/themed';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AuthScreen } from '@/components/auth/auth-screen';
import { HealthWorkerRegisterForm } from '@/components/auth/health-worker-register-form';
import { PatientRegisterForm } from '@/components/auth/patient-register-form';
import { Stack } from '@/components/layout';
import { SegmentedControl } from '@/components/segmented-control';
import { SelectField } from '@/components/select-field';
import { useGetLanguagesQuery } from '@/store/api/language-api';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { selectLanguages } from '@/store/language-slice';
import { registrationCleared } from '@/store/register-slice';
import type { UserType } from '@/store/session-slice';
import { languageChanged, selectLanguageId } from '@/store/translation-slice';
import { selectProfile } from '@/store/user-slice';

export default function RegisterScreen() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const profile = useAppSelector(selectProfile);
  const [role, setRole] = useState<UserType>('patient');

  // On this screen no registration is going on yet: it starts when a form is sent (`startRegistration`, which
  // disconnects the saved account's chat, so its calls don't ring for whoever is registering). Coming back here from
  // Verify phone or Terms (back button, Android back, swipe) ends it, so that chat connects again.
  useFocusEffect(
    useCallback(() => {
      dispatch(registrationCleared());
    }, [dispatch]),
  );

  return (
    <AuthScreen title={t('common.register')} onBack={profile && router.canGoBack() ? () => router.back() : undefined}>
      <Stack space={20}>
        <Stack space={8}>
          <Text>{t('register.as.label')}</Text>
          <SegmentedControl
            accessibilityLabel={t('register.as.label')}
            options={[
              { value: 'patient', label: t('register.as.patient'), icon: 'account' },
              { value: 'phc_worker', label: t('register.as.health_worker'), icon: 'stethoscope' },
            ]}
            value={role}
            onChange={setRole}
          />
        </Stack>

        <Text>{t('register.intro_text')}</Text>

        <LanguageSelect />

        <View style={role !== 'patient' && styles.hidden}>
          <Stack space={20}>
            <PatientRegisterForm />
          </Stack>
        </View>
        <View style={role !== 'phc_worker' && styles.hidden}>
          <Stack space={20}>
            <HealthWorkerRegisterForm />
          </Stack>
        </View>
      </Stack>
    </AuthScreen>
  );
}

function LanguageSelect() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();

  // The query refreshes the list when online; the persisted copy shows it offline and after a restart
  useGetLanguagesQuery();
  const languages = useAppSelector(selectLanguages);
  const languageId = useAppSelector(selectLanguageId);

  return (
    <SelectField
      containerStyle={styles.flush}
      label={t('register.language.label')}
      options={languages.map((language) => ({ value: language.id, label: language.name }))}
      value={languageId}
      onChange={(id) => dispatch(languageChanged(id))}
    />
  );
}

const styles = StyleSheet.create({
  flush: {
    marginBottom: 0,
  },
  hidden: {
    display: 'none',
  },
});
