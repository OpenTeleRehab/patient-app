import { skipToken } from '@reduxjs/toolkit/query/react';
import { useTranslation } from 'react-i18next';
import { Linking } from 'react-native';

import { FormLabel } from '@/components/form-label';
import { Stack } from '@/components/layout';
import { LinkText } from '@/components/link-text';
import { useGetClinicQuery } from '@/store/api/clinic-api';
import { useGetPhcServiceQuery } from '@/store/api/phc-service-api';
import { useGetPhcWorkersByIdsQuery, useGetTherapistsByIdsQuery } from '@/store/api/therapist-api';
import { selectClinic } from '@/store/clinic-slice';
import { useAppSelector } from '@/store/hooks';
import { selectPhcService } from '@/store/phc-service-slice';
import type { UserType } from '@/store/session-slice';
import { selectPatientPhcWorkers, selectTherapists } from '@/store/therapist-slice';
import { selectProfile } from '@/store/user-slice';
import { formatPhoneNumber } from '@/utils/format-phone-number';

const presentIds = (ids: (number | null | undefined)[]) => ids.filter((id): id is number => !!id);

type Contact = { key: string; dialCode?: string | null; phone?: string | null };

function ContactNumbers({ title, callHint, contacts }: { title: string; callHint: string; contacts: Contact[] }) {
  const withPhones = contacts.filter((contact) => contact.phone);

  if (!withPhones.length) {
    return null;
  }

  return (
    <Stack alignX="center" marginTop={20} space={10}>
      <FormLabel centered>{title}</FormLabel>
      {withPhones.map((contact) => (
        <LinkText
          key={contact.key}
          accessibilityHint={callHint}
          label={formatPhoneNumber(contact.dialCode, contact.phone)}
          onPress={() => Linking.openURL(`tel:+${contact.phone}`)}
        />
      ))}
    </Stack>
  );
}

export function HelpContacts({ userType }: { userType: UserType | null | undefined }) {
  const { t } = useTranslation();
  const profile = useAppSelector(selectProfile);
  const isPatient = userType === 'patient';

  useGetClinicQuery(isPatient && profile?.clinic_id ? profile.clinic_id : skipToken);
  useGetPhcServiceQuery(profile?.phc_service_id ?? skipToken);
  const therapistIds = presentIds([profile?.therapist_id, ...(profile?.secondary_therapists ?? [])]);
  const phcWorkerIds = presentIds([profile?.phc_worker_id, ...(profile?.supplementary_phc_workers ?? [])]);

  useGetTherapistsByIdsQuery(isPatient && therapistIds.length ? therapistIds : skipToken);
  useGetPhcWorkersByIdsQuery(isPatient && phcWorkerIds.length ? phcWorkerIds : skipToken);

  const storedClinic = useAppSelector(selectClinic);
  const storedPhcService = useAppSelector(selectPhcService);
  const therapists = useAppSelector(selectTherapists);
  const phcWorkers = useAppSelector(selectPatientPhcWorkers);
  // Only the user's own clinic and service (the persisted copy may be another account's)
  const clinic = storedClinic?.id === profile?.clinic_id ? storedClinic : undefined;
  const phcService = storedPhcService?.id === profile?.phc_service_id ? storedPhcService : undefined;

  const phcServiceNumbers = (
    <ContactNumbers
      callHint={t('common.call.to.phc_service')}
      contacts={[{ key: 'phc-service', dialCode: phcService?.dial_code, phone: phcService?.phone_number }]}
      title={t('common.phc_service.phone.number')}
    />
  );

  if (userType === 'phc_worker') {
    return phcServiceNumbers;
  }

  if (!isPatient) {
    return null;
  }

  return (
    <>
      <ContactNumbers
        callHint={t('common.call.to.clinic')}
        contacts={[{ key: 'clinic', dialCode: clinic?.dial_code, phone: clinic?.phone }]}
        title={t('clinic.phone.number')}
      />
      {phcServiceNumbers}
      <ContactNumbers
        callHint={t('common.call.to.therapist')}
        contacts={therapists.map((therapist) => ({
          key: `therapist-${therapist.id}`,
          dialCode: therapist.dial_code,
          phone: therapist.phone,
        }))}
        title={t('therapist.phone.numbers')}
      />
      <ContactNumbers
        callHint={t('common.call.to.phc_worker')}
        contacts={phcWorkers.map((phcWorker) => ({
          key: `phc-worker-${phcWorker.id}`,
          dialCode: phcWorker.dial_code,
          phone: phcWorker.phone,
        }))}
        title={t('common.phc_worker.phone.number')}
      />
    </>
  );
}
