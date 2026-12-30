import { zodResolver } from '@hookform/resolvers/zod';
import { skipToken } from '@reduxjs/toolkit/query/react';
import { Button } from '@rneui/themed';
import { router, useLocalSearchParams } from 'expo-router';
import { useForm, useFormState, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';

import { FormSelectField } from '@/components/form-select-field';
import { Stack } from '@/components/layout';
import { MainScreen } from '@/components/main-screen';
import { PatientHeading } from '@/components/patients/patient-heading';
import { TextField } from '@/components/text-field';
import { alert } from '@/confirm';
import { useTextFieldController } from '@/forms/use-text-field-controller';
import { usePhcWorkerPatient } from '@/hooks/use-phc-worker-patient';
import { useUnsavedChanges } from '@/hooks/use-unsaved-changes';
import { useCanSync } from '@/session/use-session';
import { useGetClinicsQuery } from '@/store/api/clinic-api';
import { useGetProvincesByUserCountryQuery } from '@/store/api/province-api';
import { useCreateReferralMutation } from '@/store/api/referral-api';
import { useGetRegionsQuery } from '@/store/api/region-api';
import { useAppSelector } from '@/store/hooks';
import { selectRegions } from '@/store/region-slice';
import { selectProfile } from '@/store/user-slice';
import type { Clinic } from '@/types/clinic';

const referralSchema = z.object({
  region_id: z.number({ error: 'error.message.required' }),
  province_id: z.number().optional(),
  to_clinic_id: z.number({ error: 'error.message.required' }),
  request_reason: z.string().trim().min(1, 'error.message.required'),
});

type ReferralForm = z.input<typeof referralSchema>;

// The clinics list may send the province as an object or as its id
const provinceOf = (clinic: Clinic & { province?: { id: number } | null }) => clinic.province?.id ?? clinic.province_id;

export default function PatientReferralScreen() {
  const { t } = useTranslation();
  const canSync = useCanSync();
  const { patientId } = useLocalSearchParams<{ patientId: string }>();
  const patient = usePhcWorkerPatient(patientId);
  const profile = useAppSelector(selectProfile);

  useGetRegionsQuery(canSync ? undefined : skipToken);
  const regions = useAppSelector(selectRegions);
  const { data: provinces = [] } = useGetProvincesByUserCountryQuery(canSync ? undefined : skipToken);
  const { data: clinics = [] } = useGetClinicsQuery(canSync && profile ? profile.country_id : skipToken);
  const [createReferral] = useCreateReferralMutation();

  const { control, handleSubmit, setValue } = useForm<ReferralForm>({
    resolver: zodResolver(referralSchema),
    mode: 'onTouched',
    defaultValues: {
      region_id: profile?.region_id ?? undefined,
      province_id: profile?.province_id ?? undefined,
      // Listed though empty: a missing key makes react-hook-form report an untouched form as dirty
      to_clinic_id: undefined,
      request_reason: '',
    },
  });
  const { isDirty } = useFormState({ control });
  const leave = useUnsavedChanges(isDirty, { title: t('phc.patient.referral') });
  const regionId = useWatch({ control, name: 'region_id' });
  const provinceId = useWatch({ control, name: 'province_id' });
  const reason = useTextFieldController({ control, name: 'request_reason' });

  if (!patient || typeof patient.id !== 'number') {
    return <MainScreen title={t('phc.patient.referral')} onBack={() => router.back()} />;
  }

  const serverId = patient.id;

  const submit = () =>
    handleSubmit(async (values) => {
      try {
        await createReferral({
          patient_id: serverId,
          to_region_id: values.region_id,
          to_clinic_id: values.to_clinic_id,
          request_reason: values.request_reason,
        }).unwrap();
      } catch {
        // The endpoint shows the error
        return;
      }

      await alert({
        variant: 'success',
        title: t('phc.patient.button.patient_referral'),
        message: t('success_message.referral.create'),
      });

      leave(() => router.back());
    })();

  return (
    <MainScreen title={t('phc.patient.referral')} onBack={() => router.back()}>
      <Stack>
        <PatientHeading description={t('phc.referral_patient_description')} patient={patient} />
        <FormSelectField
          required
          control={control}
          label={t('phc.patient.region')}
          name="region_id"
          options={regions.map((region) => ({ value: region.id, label: region.name }))}
          placeholder={t('phc.select_region')}
          onChange={() => {
            // The province and service belong to the region chosen before
            setValue('province_id', undefined);
            setValue('to_clinic_id', undefined as never);
          }}
        />
        <FormSelectField
          control={control}
          label={t('phc.patient.province')}
          name="province_id"
          options={provinces
            .filter((province) => province.region_id === regionId)
            .map((province) => ({ value: province.id, label: province.name }))}
          placeholder={t('phc.select_province')}
          onChange={() => setValue('to_clinic_id', undefined as never)}
        />
        <FormSelectField
          required
          control={control}
          label={t('phc.rehab_service')}
          name="to_clinic_id"
          options={
            provinceId
              ? clinics
                  .filter((clinic) => provinceOf(clinic) === provinceId)
                  .map((clinic) => ({ value: clinic.id, label: clinic.name }))
              : []
          }
          placeholder={t('phc.select_rehab_service')}
        />
        <TextField
          {...reason}
          multiline
          required
          label={t('phc.referral_reason')}
          numberOfLines={3}
          placeholder={t('phc.referral_reason_placeholder')}
        />
        <Stack space={10}>
          <Button disabled={!canSync} title={t('phc.refer')} onPress={submit} />
          <Button title={t('common.cancel')} type="outline" onPress={() => router.back()} />
        </Stack>
      </Stack>
    </MainScreen>
  );
}
