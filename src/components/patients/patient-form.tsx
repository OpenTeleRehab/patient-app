import { zodResolver } from '@hookform/resolvers/zod';
import { skipToken } from '@reduxjs/toolkit/query/react';
import { Button, Icon, Text, useTheme } from '@rneui/themed';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useController, useForm, useFormState, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import { z } from 'zod';

import { DateField } from '@/components/date-field';
import { FieldLabel } from '@/components/field-label';
import { FormSelectField } from '@/components/form-select-field';
import { Box, Inline } from '@/components/layout';
import { MainScreen } from '@/components/main-screen';
import { transferKey } from '@/components/patients/patient-badges';
import { PhoneNumberInput } from '@/components/phone-number-input';
import { SelectField } from '@/components/select-field';
import { TextField } from '@/components/text-field';
import { alert } from '@/confirm';
import { Spacing } from '@/constants/theme';
import { getErrorMessage } from '@/errors/api-error-message';
import { useTextFieldController } from '@/forms/use-text-field-controller';
import { useLoading } from '@/hooks/use-loading';
import { useUnsavedChanges } from '@/hooks/use-unsaved-changes';
import { useCanSync } from '@/session/use-session';
import { useGetDefinedCountriesQuery } from '@/store/api/country-api';
import { useDeletePendingSupplementaryMutation } from '@/store/api/patient-api';
import { selectCountries, selectDefinedCountries } from '@/store/country-slice';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { pendingSupplementaryRemovedOffline, selectOfflineRemovePendingSupplementary } from '@/store/patient-slice';
import { savePatient } from '@/store/patient-thunks';
import { selectOwnPhcService, selectPhcServiceWorkers } from '@/store/phc-service-slice';
import { selectProvinces } from '@/store/province-slice';
import { selectRegions } from '@/store/region-slice';
import { selectTransfers } from '@/store/transfer-slice';
import { selectProfile } from '@/store/user-slice';
import { makeStyles } from '@/theme/make-styles';
import { toast } from '@/toast';
import type { PatientInput, PhcWorkerPatient } from '@/types/patient';
import { TRANSFER_STATUS } from '@/types/transfer';
import { formatBirthDate, isDuplicatePatient, isRejectedPatient } from '@/utils/patient';

const required = (key: string) => z.string().trim().min(1, key);

const patientSchema = z.object({
  dial_code: z.string().min(1),
  phone: required('error.message.phc.patient.phone.required').regex(/^\d+$/, 'error.message.phc.patient.phone.invalid'),
  gender: required('error.message.phc.patient.gender.required'),
  date_of_birth: required('error.message.phc.patient.date_of_birth.required'),
  last_name: required('error.message.phc.patient.last_name.required'),
  first_name: required('error.message.phc.patient.first_name.required'),
  location: required('error.message.phc.patient.location.required'),
  note: z.string(),
  // The supplementary health workers who accepted; ones invited in this form are kept apart (`invited`)
  supplementary_phc_workers: z.array(z.number()),
});

type PatientFormValues = z.input<typeof patientSchema>;

const localNumber = (phone: string, dialCode: string) =>
  dialCode && phone.startsWith(dialCode) ? phone.slice(dialCode.length) : phone;

export function PatientForm({ patient }: { patient?: PhcWorkerPatient }) {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const { track } = useLoading();
  const canSync = useCanSync();
  const profile = useAppSelector(selectProfile);
  const styles = useStyles();
  const { theme } = useTheme();

  useGetDefinedCountriesQuery(canSync ? undefined : skipToken);
  const definedCountries = useAppSelector(selectDefinedCountries);
  const countryName = useAppSelector(selectCountries).find((item) => item.id === profile?.country_id)?.name;
  const regionName = useAppSelector(selectRegions).find((item) => item.id === profile?.region_id)?.name;
  const provinceName = useAppSelector(selectProvinces).find((item) => item.id === profile?.province_id)?.name;
  const phcService = useAppSelector(selectOwnPhcService);
  const workers = useAppSelector(selectPhcServiceWorkers);
  const transfers = useAppSelector(selectTransfers);
  const queuedRemovals = useAppSelector(selectOfflineRemovePendingSupplementary);
  const [deletePendingSupplementary] = useDeletePendingSupplementaryMutation();
  const [invited, setInvited] = useState<number[]>([]);

  const isEdit = !!patient;
  const isDuplicate = !!patient && isDuplicatePatient(patient);
  const isRejected = !!patient && isRejectedPatient(patient);
  const userIsoCode = useAppSelector(selectCountries).find((item) => item.id === profile?.country_id)?.iso_code;
  const defaultDialCode =
    patient?.dial_code ??
    (definedCountries.find((item) => item.iso_code === userIsoCode) ?? definedCountries[0])?.phone_code ??
    '';

  const { control, handleSubmit, resetField, setError, setValue } = useForm<PatientFormValues>({
    resolver: zodResolver(patientSchema),
    mode: 'onTouched',
    defaultValues: {
      dial_code: defaultDialCode,
      phone: patient ? localNumber(patient.phone ?? '', patient.dial_code ?? '') : '',
      gender: patient?.gender ?? '',
      date_of_birth: formatBirthDate(patient?.date_of_birth),
      last_name: patient?.last_name ?? '',
      first_name: patient?.first_name ?? '',
      location: patient?.location ?? '',
      note: patient?.note ?? '',
      supplementary_phc_workers: patient?.supplementary_phc_workers ?? [],
    },
  });
  const { isDirty } = useFormState({ control });
  const dialCode = useWatch({ control, name: 'dial_code' });
  const assigned = useWatch({ control, name: 'supplementary_phc_workers' });
  const lastName = useTextFieldController({ control, name: 'last_name' });
  const firstName = useTextFieldController({ control, name: 'first_name' });
  const note = useTextFieldController({ control, name: 'note' });
  const leave = useUnsavedChanges(isDirty || invited.length > 0, {
    title: t(isEdit ? 'phc.patient.edit' : 'phc.patient.create'),
  });

  // The defined countries may arrive after the form opened (first use online). The code becomes the default value, as
  // setting it would count as an unsaved change.
  useEffect(() => {
    if (!dialCode && defaultDialCode) {
      resetField('dial_code', { defaultValue: defaultDialCode });
    }
  }, [defaultDialCode, dialCode, resetField]);

  useEffect(() => {
    if (isDuplicate) {
      setError('phone', { type: 'duplicate', message: 'error.message.phc.patient.phone_exist' });
    }
  }, [isDuplicate, setError]);

  const pending =
    patient && typeof patient.id === 'number'
      ? transfers.filter(
          (transfer) =>
            transfer.patient_id === patient.id &&
            transfer.therapist_type === 'supplementary' &&
            !queuedRemovals.some((item) => item.transfer_id === transfer.id),
        )
      : [];
  const workerName = (id: number) => {
    const worker = workers.find((item) => item.id === id);

    return worker ? `${worker.last_name} ${worker.first_name}` : undefined;
  };

  const available = workers.filter(
    (worker) =>
      worker.id !== profile?.id &&
      !assigned.includes(worker.id) &&
      !invited.includes(worker.id) &&
      !pending.some((transfer) => transfer.to_therapist_id === worker.id),
  );

  const withdrawPending = async (transferId: number) => {
    if (!canSync) {
      dispatch(pendingSupplementaryRemovedOffline({ transfer_id: transferId, owner_id: profile?.id }));
      toast.success(t('phc.patient.message.pending_supplementary_phc_worker_removed'));
      return;
    }

    try {
      await track(deletePendingSupplementary(transferId).unwrap());
      toast.success(t('phc.patient.message.pending_supplementary_phc_worker_removed'));
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const save = () =>
    handleSubmit(async (values) => {
      const input: PatientInput = {
        ...values,
        phone: `${values.dial_code}${values.phone}`,
        supplementary_phc_workers: [...values.supplementary_phc_workers, ...invited],
      };

      let outcome;

      try {
        outcome = await track(dispatch(savePatient({ patient, input, canSync })).unwrap());
      } catch (error) {
        await alert({
          variant: 'error',
          title: t(isEdit ? 'phc.patient.edit' : 'phc.patient.create'),
          message: getErrorMessage(error),
        });

        return;
      }

      if (outcome === 'phoneTaken') {
        setError('phone', { type: 'taken', message: 'error.message.phc.patient.phone_exist' }, { shouldFocus: true });
        return;
      }

      toast.success(
        t(
          outcome === 'savedOffline'
            ? 'phc.patient.message.create_offline_success'
            : outcome === 'updated'
              ? 'phc.patient.message.update_success'
              : 'phc.patient.message.create_success',
        ),
      );

      leave(() => router.back());
    })();

  return (
    <MainScreen title={t(isEdit ? 'phc.patient.edit' : 'phc.patient.create')} onBack={() => router.back()}>
      {isRejected ? (
        <View accessible accessibilityRole="alert" style={styles.syncError}>
          <Icon color={theme.colors.errorAccent} name="error-outline" size={20} type="material" />
          <Text style={styles.syncErrorText}>
            {[t('common.sync_failed'), patient?.sync_error && t(patient.sync_error)].filter(Boolean).join(': ')}
          </Text>
        </View>
      ) : null}
      {/* The code and number fields carry the label for screen readers, with "required" for the asterisk */}
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <FieldLabel required>{t('phc.patient.phone')}</FieldLabel>
      </View>
      <PhoneRow control={control} countries={definedCountries} />

      <Inline space="two">
        <TextField disabled containerStyle={styles.column} label={t('phc.patient.country')} value={countryName ?? ''} />
        <TextField disabled containerStyle={styles.column} label={t('phc.patient.region')} value={regionName ?? ''} />
      </Inline>
      <Inline space="two">
        <TextField
          disabled
          containerStyle={styles.column}
          label={t('phc.patient.province')}
          value={provinceName ?? ''}
        />
        <TextField
          disabled
          containerStyle={styles.column}
          label={t('phc.patient.phc_service')}
          value={phcService?.name ?? ''}
        />
      </Inline>

      <FormSelectField
        required
        control={control}
        label={t('phc.patient.gender')}
        name="gender"
        options={[
          { value: 'male', label: t('phc.patient.gender.male') },
          { value: 'female', label: t('phc.patient.gender.female') },
          { value: 'other', label: t('phc.patient.gender.other') },
        ]}
        placeholder={t('phc.patient.gender.placeholder')}
      />
      <DateField
        required
        showAge
        control={control}
        label={t('phc.patient.date_of_birth')}
        maximumDate={new Date()}
        name="date_of_birth"
        placeholder={t('phc.patient.date_of_birth.placeholder')}
      />
      <TextField
        {...lastName}
        required
        autoCapitalize="words"
        label={t('phc.patient.last_name')}
        placeholder={t('phc.patient.last_name.placeholder')}
      />
      <TextField
        {...firstName}
        required
        autoCapitalize="words"
        label={t('phc.patient.first_name')}
        placeholder={t('phc.patient.first_name.placeholder')}
      />
      <FormSelectField
        required
        control={control}
        label={t('phc.patient.location')}
        name="location"
        options={[
          { value: 'rural_area', label: t('phc.patient.location.rural_area') },
          { value: 'urban_area', label: t('phc.patient.location.urban_area') },
          { value: 'n/a', label: t('phc.patient.location.n/a') },
        ]}
        placeholder={t('phc.patient.location.placeholder')}
      />

      <SelectField
        // Always empty: picking a health worker adds them below
        disabled={!available.length}
        label={t('phc.patient.supplementary_phc_workers')}
        options={available.map((worker) => ({ value: worker.id, label: `${worker.last_name} ${worker.first_name}` }))}
        placeholder={t(
          available.length ? 'phc.patient.supplementary_phc_workers.placeholder' : 'phc.patient.no_more_option',
        )}
        value={undefined}
        onChange={(id) => setInvited((current) => [...current, id])}
      />
      {(assigned.length > 0 || invited.length > 0) && (
        <Inline wrap space="two" style={styles.chips}>
          {assigned.map((id) => (
            <WorkerChip
              key={id}
              color={theme.colors.primary}
              label={workerName(id) ?? String(id)}
              onRemove={() =>
                setValue(
                  'supplementary_phc_workers',
                  assigned.filter((item) => item !== id),
                  { shouldDirty: true },
                )
              }
            />
          ))}
          {invited.map((id) => (
            <WorkerChip
              key={id}
              color={theme.colors.primary}
              label={workerName(id) ?? String(id)}
              // Same blue as the accepted ones, so the status text is what says it's only invited when the form is saved
              status={t(transferKey(TRANSFER_STATUS.INVITED))}
              onRemove={() => setInvited((current) => current.filter((item) => item !== id))}
            />
          ))}
        </Inline>
      )}
      {pending.length > 0 && (
        <Box marginBottom="three">
          <FieldLabel>{t('phc.patient.supplementary_phc_workers.pending_accept_decline')}</FieldLabel>
          <Inline wrap space="two">
            {pending.map((transfer) => (
              <WorkerChip
                key={transfer.id}
                color={transfer.status === TRANSFER_STATUS.DECLINED ? theme.colors.errorAccent : theme.colors.warning}
                label={
                  transfer.to_therapist
                    ? `${transfer.to_therapist.last_name} ${transfer.to_therapist.first_name}`
                    : (workerName(transfer.to_therapist_id) ?? '')
                }
                status={t(transferKey(transfer.status))}
                onRemove={() => withdrawPending(transfer.id)}
              />
            ))}
          </Inline>
        </Box>
      )}

      <TextField
        {...note}
        multiline
        inputStyle={styles.note}
        label={t('phc.patient.note')}
        numberOfLines={4}
        placeholder={t('phc.patient.note.placeholder')}
      />

      <Box marginTop={10}>
        <Button
          disabled={!isDirty && !invited.length && !isDuplicate && !isRejected}
          title={t(isEdit ? 'phc.patient.button.confirm_change' : 'common.submit')}
          onPress={save}
        />
      </Box>
    </MainScreen>
  );
}

function PhoneRow({
  control,
  countries,
}: {
  control: ReturnType<typeof useForm<PatientFormValues>>['control'];
  countries: { name: string; phone_code?: string }[];
}) {
  const { t } = useTranslation();
  const { errors } = useFormState({ control, name: 'phone' });
  const { field: dialCode } = useController({ control, name: 'dial_code' });
  const styles = useStyles();
  const phoneError = errors.phone?.message;

  return (
    <Box marginBottom="three">
      <Inline alignY="top" space="two">
        <View style={styles.dialCode}>
          <SelectField
            accessibilityLabel={t('phc.patient.dial_code')}
            options={countries
              .filter((country) => !!country.phone_code)
              .map((country) => ({
                value: country.phone_code as string,
                label: `${country.name} (+${country.phone_code})`,
                inputLabel: `+${country.phone_code}`,
              }))}
            sheetHeight={0.85}
            value={dialCode.value as string}
            onChange={dialCode.onChange}
          />
        </View>
        <View style={styles.column}>
          <PhoneNumberInput
            accessibilityLabel={`${t('phc.patient.phone')}, ${t('common.required')}`}
            control={control}
            name="phone"
            placeholder={t('phc.patient.phone.placeholder')}
          />
        </View>
      </Inline>
      {/* The number field announces the error itself */}
      {!!phoneError && <Text style={styles.error}>{t(phoneError)}</Text>}
    </Box>
  );
}

function WorkerChip({
  label,
  color,
  status,
  onRemove,
}: {
  label: string;
  color: string;
  status?: string;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const styles = useStyles();
  const { theme } = useTheme();

  return (
    <View style={[styles.chip, { backgroundColor: color }]}>
      <Text style={styles.chipText}>{status ? `${label} · ${status}` : label}</Text>
      <Pressable
        accessibilityLabel={`${t('common.remove')} ${label}`}
        accessibilityRole="button"
        hitSlop={12}
        onPress={onRemove}
      >
        <Icon color={theme.colors.white} name="highlight-off" size={20} />
      </Pressable>
    </View>
  );
}

const useStyles = makeStyles((theme) => ({
  syncError: {
    alignItems: 'flex-start',
    backgroundColor: '#FDECEC',
    borderRadius: 8,
    flexDirection: 'row',
    gap: Spacing.two,
    marginBottom: Spacing.three,
    padding: Spacing.three,
  },
  // The brand red is under 4.5:1 for body text on this background; a darker red reads
  syncErrorText: {
    color: '#B3261E',
    flex: 1,
  },
  column: {
    flex: 1,
  },
  dialCode: {
    width: 110,
  },
  error: {
    color: theme.colors.error,
    fontSize: 12,
    marginTop: Spacing.one,
  },
  chips: {
    marginBottom: Spacing.three,
  },
  chip: {
    alignItems: 'center',
    maxWidth: '100%',
    borderRadius: 16,
    flexDirection: 'row',
    gap: Spacing.one,
    paddingLeft: 12,
    paddingRight: 6,
    paddingVertical: Spacing.one,
  },
  chipText: {
    color: theme.colors.white,
    flexShrink: 1,
    fontSize: 13,
  },
  note: {
    minHeight: 90,
    textAlignVertical: 'top',
  },
}));
