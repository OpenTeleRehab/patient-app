import { zodResolver } from '@hookform/resolvers/zod';
import { skipToken } from '@reduxjs/toolkit/query/react';
import { Button } from '@rneui/themed';
import { router, useLocalSearchParams } from 'expo-router';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';

import { FormSelectField } from '@/components/form-select-field';
import { Stack } from '@/components/layout';
import { MainScreen } from '@/components/main-screen';
import { PatientHeading } from '@/components/patients/patient-heading';
import { alert } from '@/confirm';
import { usePhcWorkerPatient } from '@/hooks/use-phc-worker-patient';
import { useCanSync } from '@/session/use-session';
import { useGetPhcServiceWorkersQuery } from '@/store/api/phc-service-api';
import { useCreateTransferMutation } from '@/store/api/transfer-api';
import { useAppSelector } from '@/store/hooks';
import { selectPhcServiceWorkers } from '@/store/phc-service-slice';
import { selectProfile } from '@/store/user-slice';

const transferSchema = z.object({
  to_therapist_id: z.number({ error: 'error.message.required' }),
});

type TransferForm = z.input<typeof transferSchema>;

export default function PatientTransferScreen() {
  const { t } = useTranslation();
  const canSync = useCanSync();
  const { patientId } = useLocalSearchParams<{ patientId: string }>();
  const patient = usePhcWorkerPatient(patientId);
  const profile = useAppSelector(selectProfile);

  useGetPhcServiceWorkersQuery(
    canSync && profile?.phc_service_id ? { phc_service_id: profile.phc_service_id } : skipToken,
  );

  const workers = useAppSelector(selectPhcServiceWorkers).filter((worker) => worker.id !== profile?.id);
  const [createTransfer] = useCreateTransferMutation();
  const { control, handleSubmit } = useForm<TransferForm>({ resolver: zodResolver(transferSchema), mode: 'onTouched' });

  if (!patient || typeof patient.id !== 'number' || !profile) {
    return <MainScreen title={t('phc.patient.transfer')} onBack={() => router.back()} />;
  }

  const serverId = patient.id;
  const fromId = profile.id;

  const submit = () =>
    handleSubmit(async ({ to_therapist_id }) => {
      try {
        await createTransfer({
          patient_id: serverId,
          phc_service_id: profile.phc_service_id,
          from_therapist_id: fromId,
          to_therapist_id,
          therapist_type: 'lead',
        }).unwrap();
      } catch {
        // The endpoint shows the error
        return;
      }

      await alert({
        variant: 'success',
        title: t('phc.patient.transfer'),
        message: t('success_message.transfer.create'),
      });

      router.back();
    })();

  return (
    <MainScreen title={t('phc.patient.transfer')} onBack={() => router.back()}>
      <Stack>
        <PatientHeading description={t('phc.transfer_patient_description')} patient={patient} />
        <FormSelectField
          required
          control={control}
          label={t('phc.phc_worker')}
          name="to_therapist_id"
          options={workers.map((worker) => ({ value: worker.id, label: `${worker.last_name} ${worker.first_name}` }))}
          placeholder={t('phc.select_phc_worker')}
        />
        <Stack space={10}>
          <Button disabled={!canSync} title={t('phc.patient.button.patient_transfer')} onPress={submit} />
          <Button title={t('common.cancel')} type="outline" onPress={() => router.back()} />
        </Stack>
      </Stack>
    </MainScreen>
  );
}
