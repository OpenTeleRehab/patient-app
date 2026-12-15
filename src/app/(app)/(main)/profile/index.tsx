import { skipToken } from '@reduxjs/toolkit/query/react';
import { Button, Text, useTheme } from '@rneui/themed';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Stack } from '@/components/layout';
import { MainScreen } from '@/components/main-screen';
import { alert, confirm } from '@/confirm';
import { getErrorMessage, isRejectedByServer } from '@/errors/api-error-message';
import { downloadFailureMessage } from '@/errors/download-error';
import { useLoading } from '@/hooks/use-loading';
import { routes } from '@/navigation/routes';
import { useCanSync, useSession } from '@/session/use-session';
import { persistor } from '@/store';
import { selectAccount } from '@/store/account-slice';
import { useGetCountriesQuery } from '@/store/api/country-api';
import { useGetLanguagesQuery } from '@/store/api/language-api';
import { useGetPhcServicesQuery } from '@/store/api/phc-service-api';
import { useGetProfessionsQuery } from '@/store/api/profession-api';
import { useGetHealthWorkerProfileQuery } from '@/store/api/user-api';
import { deleteAccount } from '@/store/auth-thunks';
import { selectCountries } from '@/store/country-slice';
import { useAppDispatch, useAppSelector, useAppStore } from '@/store/hooks';
import { selectLanguages } from '@/store/language-slice';
import { downloadPatientData } from '@/store/patient-data-thunks';
import { selectOwnPhcService } from '@/store/phc-service-slice';
import { selectProfessions } from '@/store/profession-slice';
import { selectLanguageId } from '@/store/translation-slice';
import { selectProfile } from '@/store/user-slice';
import { makeStyles } from '@/theme/make-styles';
import { toast } from '@/toast';
import { formatAge, formatDate, parseDate } from '@/utils/date';
import type { DownloadPlace } from '@/utils/downloads';
import { formatPhoneNumber } from '@/utils/format-phone-number';

// A zip isn't opened by anything on the phone, so the message says where to find it. A folder the user picked
// (Android 9 and older) needs no directions.
const DATA_SAVED_KEYS: Record<DownloadPlace, string> = {
  downloads: 'user.download_my_data.saved_to_downloads',
  files: 'user.download_my_data.saved_to_files',
  gallery: 'activity.file_has_been_downloaded_successfully',
  'picked-folder': 'activity.file_has_been_downloaded_successfully',
};

// Read as one phrase by screen readers
function Detail({ label, value }: { label: string; value?: string | null }) {
  const styles = useStyles();

  return (
    <View accessible accessibilityLabel={`${label}, ${value || '-'}`} style={styles.detail}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value || '-'}</Text>
    </View>
  );
}

export default function ProfileScreen() {
  const { theme } = useTheme();
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const store = useAppStore();
  const { track } = useLoading();
  const { isHealthWorker } = useSession();
  const canSync = useCanSync();
  const profile = useAppSelector(selectProfile);
  const { phone, dialCode } = useAppSelector(selectAccount);

  // The queries refresh the lists when online; the persisted copies show the names offline. A health worker's
  // profile is refreshed too (the `user` slice saves it), so a stale saved copy doesn't linger.
  useGetHealthWorkerProfileQuery(isHealthWorker && canSync ? undefined : skipToken);
  useGetLanguagesQuery();
  useGetCountriesQuery(isHealthWorker ? undefined : skipToken);
  useGetProfessionsQuery(isHealthWorker && profile ? profile.country_id : skipToken);
  useGetPhcServicesQuery(isHealthWorker ? undefined : skipToken);
  const languages = useAppSelector(selectLanguages);
  const appLanguageId = useAppSelector(selectLanguageId);
  const countries = useAppSelector(selectCountries);
  const professions = useAppSelector(selectProfessions);
  const phcService = useAppSelector(selectOwnPhcService);

  if (!profile) {
    return null;
  }

  const downloadData = async () => {
    try {
      const place = await track(dispatch(downloadPatientData()).unwrap());

      if (place) {
        toast.success(t(DATA_SAVED_KEYS[place]));
      }
    } catch (error) {
      const message = downloadFailureMessage(error, store.getState(), { action: 'downloadPatientData' });

      if (message) {
        await alert({ variant: 'error', title: t('user.download_my_data'), message });
      }
    }
  };

  const requestDeletion = async () => {
    const isConfirmed = await confirm({
      title: t('user.request_to_delete'),
      message: t('user.are_you_sure_to_delete'),
      icon: 'delete-forever',
      destructive: true,
    });

    if (!isConfirmed) {
      return;
    }

    try {
      await track(dispatch(deleteAccount()).unwrap());
    } catch (error) {
      await alert({
        variant: 'error',
        title: t('user.request_to_delete'),
        message: isRejectedByServer(error) ? t('user.delete.failed') : getErrorMessage(error),
      });

      return;
    }

    // Written at once: killed before the next save, the deleted account would come back as a Login with nothing
    // to sign in to
    persistor.flush().catch(() => undefined);

    // Shown over the register screen the app has switched to
    await alert({ variant: 'success', title: t('user.request_to_delete'), message: t('user.delete.success') });
  };

  // An account without a profile language (e.g. created on the web) uses the app's language
  const language = languages.find((item) => item.id === (profile.language_id ?? appLanguageId))?.name;
  const genders: Record<string, string> = {
    male: t('gender.male'),
    female: t('gender.female'),
    other: t('gender.other'),
  };
  const birthDate = parseDate(profile.date_of_birth);
  const age = formatAge(birthDate);

  return (
    <MainScreen
      headerAction={{
        label: t('common.edit'),
        icon: 'edit-2',
        // Shown but dimmed offline, so it's clear editing needs a connection
        disabled: !canSync,
        onPress: () => router.push(routes.profileEdit),
      }}
      title={t('preferences')}
      onBack={() => router.back()}
    >
      <Stack space={20}>
        <View>
          <Detail label={t('first.name')} value={profile.first_name} />
          <Detail label={t('last.name')} value={profile.last_name} />
          {isHealthWorker ? (
            <>
              <Detail label={t('common.email')} value={profile.email} />
              <Detail
                label={t('common.profession')}
                value={professions.find((item) => item.id === profile.profession_id)?.name}
              />
              <Detail
                label={t('common.country')}
                value={countries.find((item) => item.id === profile.country_id)?.name}
              />
              <Detail label={t('phc.patient.phc_service')} value={phcService?.name} />
              <Detail label={t('common.language')} value={language} />
            </>
          ) : (
            <>
              <Detail label={t('common.gender')} value={profile.gender ? genders[profile.gender] : undefined} />
              <Detail
                label={t('date.of.birth')}
                value={birthDate ? [formatDate(birthDate), age && `(${age})`].filter(Boolean).join(' ') : undefined}
              />
              <Detail label={t('common.language')} value={language} />
              <Detail label={t('phone.number')} value={formatPhoneNumber(dialCode, phone)} />
            </>
          )}
        </View>

        <Stack space={10}>
          <Button
            disabled={!canSync}
            title={t('pin.change')}
            type="outline"
            onPress={() => router.push(routes.confirmPin)}
          />
          {isHealthWorker ? (
            <Button
              disabled={!canSync}
              title={t('password.change')}
              onPress={() => router.push(routes.changePassword)}
            />
          ) : (
            <>
              <Button
                disabled={!canSync}
                icon={{ type: 'material', name: 'download', color: theme.colors.white }}
                title={t('user.download_my_data')}
                onPress={downloadData}
              />
              <Button
                color={theme.colors.errorAccent}
                disabled={!canSync}
                icon={{ type: 'material', name: 'delete-forever', color: theme.colors.white }}
                title={t('user.delete')}
                onPress={requestDeletion}
              />
            </>
          )}
        </Stack>
      </Stack>
    </MainScreen>
  );
}

const useStyles = makeStyles((theme) => ({
  detail: {
    borderBottomColor: theme.colors.inputBackground,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: 12,
  },
  label: {
    color: theme.colors.textSecondary,
    fontSize: 14,
    marginBottom: 4,
  },
  value: {
    color: theme.colors.text,
    fontSize: 17,
  },
}));
