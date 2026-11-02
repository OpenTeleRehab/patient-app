import { zodResolver } from '@hookform/resolvers/zod';
import { skipToken } from '@reduxjs/toolkit/query/react';
import { Button } from '@rneui/themed';
import { router, usePreventRemove } from 'expo-router';
import { useEffect, useState } from 'react';
import { useForm, useFormState } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Keyboard } from 'react-native';
import { z } from 'zod';

import { DateField } from '@/components/date-field';
import { FormSelectField } from '@/components/form-select-field';
import { Box } from '@/components/layout';
import { MainScreen } from '@/components/main-screen';
import { TextField } from '@/components/text-field';
import { alert, confirm } from '@/confirm';
import { getErrorMessage, isRejectedByServer } from '@/errors/api-error-message';
import { useTextFieldController } from '@/forms/use-text-field-controller';
import { useLoading } from '@/hooks/use-loading';
import { useCanSync, useSession } from '@/session/use-session';
import { selectAccount } from '@/store/account-slice';
import { useGetCountriesQuery } from '@/store/api/country-api';
import { useGetLanguagesQuery } from '@/store/api/language-api';
import { useGetPhcServicesQuery } from '@/store/api/phc-service-api';
import { useGetProfessionsQuery } from '@/store/api/profession-api';
import { updateProfile } from '@/store/auth-thunks';
import { selectCountries } from '@/store/country-slice';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { selectLanguages } from '@/store/language-slice';
import { selectOwnPhcService } from '@/store/phc-service-slice';
import { selectProfessions } from '@/store/profession-slice';
import { languageChanged, selectLanguageId } from '@/store/translation-slice';
import { selectProfile } from '@/store/user-slice';
import { toast } from '@/toast';
import type { ProfileUpdate } from '@/types/user';
import { formatDate, parseDate } from '@/utils/date';
import { formatPhoneNumber } from '@/utils/format-phone-number';

const profileSchema = z.object({
  first_name: z.string().trim().min(1, 'error.message.required'),
  last_name: z.string().trim().min(1, 'error.message.required'),
  gender: z.string().optional(),
  date_of_birth: z.string().optional(),
  language_id: z.number().optional(),
});

export default function EditProfileScreen() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const { track } = useLoading();
  const { isHealthWorker } = useSession();
  const canSync = useCanSync();
  const profile = useAppSelector(selectProfile);

  useGetLanguagesQuery();
  const languages = useAppSelector(selectLanguages);
  const appLanguageId = useAppSelector(selectLanguageId);
  const { phone, dialCode } = useAppSelector(selectAccount);

  // Health workers' read-only details: the queries refresh the lists online, the persisted copies show them offline
  useGetCountriesQuery(isHealthWorker ? undefined : skipToken);
  useGetProfessionsQuery(isHealthWorker && profile ? profile.country_id : skipToken);
  useGetPhcServicesQuery(isHealthWorker ? undefined : skipToken);
  const countryName = useAppSelector(selectCountries).find((item) => item.id === profile?.country_id)?.name;
  const professionName = useAppSelector(selectProfessions).find((item) => item.id === profile?.profession_id)?.name;
  const phcService = useAppSelector(selectOwnPhcService);

  const birthDate = parseDate(profile?.date_of_birth);
  const form = useForm({
    resolver: zodResolver(profileSchema),
    mode: 'onTouched',
    defaultValues: {
      first_name: profile?.first_name ?? '',
      last_name: profile?.last_name ?? '',
      gender: profile?.gender ?? undefined,
      date_of_birth: birthDate ? formatDate(birthDate) : undefined,
      // An account without a profile language (e.g. created on the web) starts from the app's language, which
      // saving stores
      language_id: profile?.language_id ?? appLanguageId,
    },
  });
  const { isDirty } = useFormState({ control: form.control });
  const firstNameProps = useTextFieldController({ control: form.control, name: 'first_name' });
  const lastNameProps = useTextFieldController({ control: form.control, name: 'last_name' });

  // Leaving with unsaved changes asks first. Set once the user discards or the profile is saved, to let the
  // screen go.
  const [canLeave, setCanLeave] = useState(false);
  const [isSaved, setIsSaved] = useState(false);

  usePreventRemove(isDirty && !canLeave, async ({ repeat }) => {
    Keyboard.dismiss();
    const discard = await confirm({
      title: t('edit.profile.title'),
      message: t('edit.profile.discard.message'),
      confirmText: t('common.ok'),
      destructive: true,
      cancelText: t('common.cancel'),
    });

    if (discard) {
      setCanLeave(true);
      repeat();
    }
  });

  const save = form.handleSubmit(async (values) => {
    const language = languages.find((item) => item.id === values.language_id);
    // Health workers: /user/update-information reads profession_id and language_code without checking they're
    // there, and fails with "Undefined array key" otherwise, so both are always sent (null when unknown: JSON
    // would drop undefined)
    const changes: ProfileUpdate = isHealthWorker
      ? {
          first_name: values.first_name,
          last_name: values.last_name,
          language_id: values.language_id,
          language_code: language?.code ?? null,
          profession_id: profile?.profession_id ?? null,
        }
      : {
          first_name: values.first_name,
          last_name: values.last_name,
          gender: values.gender,
          date_of_birth: values.date_of_birth,
          language_id: values.language_id,
        };

    try {
      await track(dispatch(updateProfile(changes)).unwrap());
    } catch (error) {
      await alert({
        variant: 'error',
        title: t('edit.profile.title'),
        message: isRejectedByServer(error) ? t('error.message.edit.profile') : getErrorMessage(error),
      });

      return;
    }

    if (values.language_id) {
      dispatch(languageChanged(values.language_id));
    }

    toast.success(t('success.message.edit.profile'));
    setCanLeave(true);
    setIsSaved(true);
  });

  // Back to the profile once saved, after the render that lifts the unsaved-changes prompt
  useEffect(() => {
    if (isSaved) {
      router.back();
    }
  }, [isSaved]);

  if (!profile) {
    return null;
  }

  return (
    <MainScreen title={t('edit.profile.title')} onBack={() => router.back()}>
      <TextField autoCapitalize="words" autoComplete="given-name" label={t('first.name')} {...firstNameProps} />
      <TextField autoCapitalize="words" autoComplete="family-name" label={t('last.name')} {...lastNameProps} />
      {isHealthWorker ? (
        <>
          <TextField disabled label={t('common.email')} value={profile.email ?? ''} />
          <TextField disabled label={t('common.profession')} value={professionName ?? ''} />
          <TextField disabled label={t('common.country')} value={countryName ?? ''} />
          <TextField disabled label={t('phc.patient.phc_service')} value={phcService?.name ?? ''} />
        </>
      ) : null}
      {!isHealthWorker && (
        <>
          <FormSelectField
            control={form.control}
            label={t('common.gender')}
            name="gender"
            options={[
              { value: 'male', label: t('gender.male') },
              { value: 'female', label: t('gender.female') },
              { value: 'other', label: t('gender.other') },
            ]}
          />
          <DateField
            showAge
            ageKey="age.dob"
            control={form.control}
            label={t('date.of.birth')}
            maximumDate={new Date()}
            name="date_of_birth"
          />
        </>
      )}
      <FormSelectField
        control={form.control}
        label={t('common.language')}
        name="language_id"
        options={languages.map((language) => ({ value: language.id, label: language.name }))}
      />
      {!isHealthWorker && <TextField disabled label={t('phone.number')} value={formatPhoneNumber(dialCode, phone)} />}

      <Box marginTop={10}>
        <Button disabled={!canSync || !isDirty} title={t('common.save')} onPress={() => save()} />
      </Box>
    </MainScreen>
  );
}
