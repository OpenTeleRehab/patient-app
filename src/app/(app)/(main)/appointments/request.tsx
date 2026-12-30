import { zodResolver } from '@hookform/resolvers/zod';
import { Button, CheckBox } from '@rneui/themed';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { useController, useForm, useFormState, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { z } from 'zod';

import { DateField } from '@/components/date-field';
import { FieldLabel } from '@/components/field-label';
import { FormSelectField } from '@/components/form-select-field';
import { Box, Inline, Stack } from '@/components/layout';
import { MainScreen } from '@/components/main-screen';
import { alert } from '@/confirm';
import { RadioIcons } from '@/constants/rneui';
import { getErrorMessage, isRejectedByServer } from '@/errors/api-error-message';
import { useAppointment } from '@/hooks/use-appointment';
import { useUnsavedChanges } from '@/hooks/use-unsaved-changes';
import { routes } from '@/navigation/routes';
import { allowExactAppointmentReminders } from '@/notifications/appointment-reminder-scheduler';
import { useCanSync } from '@/session/use-session';
import { useRequestAppointmentMutation } from '@/store/api/appointment-api';
import { formatUtcDateTime } from '@/store/api/date-params';
import { useAppSelector } from '@/store/hooks';
import { selectProfessions } from '@/store/profession-slice';
import { selectPatientPhcWorkers, selectTherapists } from '@/store/therapist-slice';
import { selectProfile } from '@/store/user-slice';
import { toast } from '@/toast';
import type { Appointment } from '@/types/appointment';
import { formatDate, formatTime, fromUtc, parseDate } from '@/utils/date';

const combine = (date: string, time: string) => {
  const day = parseDate(date);
  const [hours, minutes] = time.split(':').map(Number);

  if (!day || Number.isNaN(hours)) {
    return undefined;
  }

  day.setHours(hours, minutes, 0, 0);
  return day;
};

const requestSchema = z
  .object({
    type: z.enum(['online', 'in_person']),
    careProviderType: z.enum(['therapist', 'phc_worker'], { message: 'error.message.choose.therapist_phc_worker' }),
    therapistId: z.number({ message: 'error.message.choose.therapist_phc_worker' }),
    date: z.string().min(1, 'error.message.select.time'),
    from: z.string().min(1, 'error.message.select.time'),
    to: z.string().min(1, 'error.message.select.time'),
  })
  .superRefine((values, context) => {
    const start = combine(values.date, values.from);
    const end = combine(values.date, values.to);

    if (start && start < new Date()) {
      context.addIssue({ code: 'custom', path: ['from'], message: 'error.message.appointment.from.validate.error' });
    }

    if (start && end && end <= start) {
      context.addIssue({ code: 'custom', path: ['to'], message: 'error.message.appointment.to.validate.error' });
    }
  });

type RequestValues = z.input<typeof requestSchema>;

const DEFAULT_LENGTH_MINUTES = 15;
// Appointments end on the day they start
const LAST_MINUTE_OF_DAY = '23:59';

export default function RequestAppointmentScreen() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ id?: string }>();
  const appointment = useAppointment(Number(params.id));
  const isEditing = !!params.id && !!appointment;
  const canSync = useCanSync();
  const profile = useAppSelector(selectProfile);
  const therapists = useAppSelector(selectTherapists);
  const phcWorkers = useAppSelector(selectPatientPhcWorkers);
  const professions = useAppSelector(selectProfessions);
  const [requestAppointment] = useRequestAppointmentMutation();
  const hasPhcWorker = !!profile?.phc_worker_id;

  const form = useForm<RequestValues>({
    resolver: zodResolver(requestSchema),
    mode: 'onTouched',
    defaultValues: initialValues(appointment, profile?.therapist_id, hasPhcWorker, phcWorkers),
  });
  const { isDirty } = useFormState({ control: form.control });
  const leave = useUnsavedChanges(isDirty, {
    title: t(isEditing ? 'appointment.edit_appointment' : 'appointment.request_appointment'),
  });
  const careProviderType = useWatch({ control: form.control, name: 'careProviderType' });
  const { field: typeField } = useController({ control: form.control, name: 'type' });

  // A new request: choosing therapist or health worker picks the patient's own one
  const { setValue } = form;

  useEffect(() => {
    if (!isEditing && careProviderType) {
      const id = careProviderType === 'phc_worker' ? profile?.phc_worker_id : profile?.therapist_id;

      if (id) {
        setValue('therapistId', id, { shouldValidate: false });
      }
    }
  }, [careProviderType, isEditing, profile?.phc_worker_id, profile?.therapist_id, setValue]);

  const withProfession = (professionId?: number | null) => {
    const name = professions.find((profession) => profession.id === professionId)?.name;

    return name ? ` - ${name}` : '';
  };

  const people = careProviderType === 'phc_worker' ? phcWorkers : therapists;

  const submit = form.handleSubmit(async (values) => {
    const start = combine(values.date, values.from);
    const end = combine(values.date, values.to);

    if (!start || !end || !profile) {
      return;
    }

    if (
      appointment &&
      isEditing &&
      fromUtc(appointment.start_date).getTime() === start.getTime() &&
      fromUtc(appointment.end_date).getTime() === end.getTime() &&
      appointment.type === values.type
    ) {
      leave(() => router.back());
      return;
    }

    try {
      await requestAppointment({
        id: isEditing ? appointment?.id : null,
        patient_id: profile.id,
        therapist_id: values.therapistId,
        start_date: formatUtcDateTime(start),
        end_date: formatUtcDateTime(end),
        type: values.type,
      }).unwrap();
    } catch (error) {
      // A refusal's message is a translation key (e.g. error_message.appointment_overlap)
      await alert({
        variant: 'error',
        title: t('appointment'),
        message: isRejectedByServer(error) && error.message ? t(error.message) : getErrorMessage(error),
      });

      return;
    }

    toast.success(t('appointment.request_has_been_submitted_successfully'));
    // Editing came from the detail screen, which shows the old times: back to the list
    leave(() => (isEditing ? router.dismissTo(routes.appointments) : router.back()));

    // Once accepted, its reminder 10 minutes before has to come on time
    allowExactAppointmentReminders();
  });

  const today = new Date();

  today.setHours(0, 0, 0, 0);

  return (
    <MainScreen
      title={t(isEditing ? 'appointment.edit_appointment' : 'appointment.request_appointment')}
      onBack={() => router.back()}
    >
      <Box marginBottom={12}>
        <FieldLabel>{t('appointment.type')}</FieldLabel>
        {/* The radios are read with the group's name */}
        <View accessibilityLabel={t('appointment.type')} accessibilityRole="radiogroup">
          <Inline wrap space={10}>
            {(['online', 'in_person'] as const).map((type) => (
              <CheckBox
                key={type}
                accessibilityRole="radio"
                accessibilityState={{ checked: typeField.value === type }}
                checked={typeField.value === type}
                {...RadioIcons}
                title={t(`appointment.type.${type}`)}
                onPress={() => typeField.onChange(type)}
              />
            ))}
          </Inline>
        </View>
      </Box>

      {hasPhcWorker ? (
        <FormSelectField
          control={form.control}
          // Who it's with can't change once requested
          disabled={isEditing}
          label={t('appointment.choose_therapist_phc_worker')}
          name="careProviderType"
          options={[
            { value: 'phc_worker', label: t('appointment.phc_worker') },
            { value: 'therapist', label: t('appointment.therapist') },
          ]}
          placeholder={t('appointment.choose_therapist_phc_worker')}
        />
      ) : null}
      {!!careProviderType && (
        <FormSelectField
          control={form.control}
          disabled={isEditing}
          label={t(careProviderType === 'phc_worker' ? 'appointment.phc_worker' : 'appointment.therapist')}
          name="therapistId"
          options={people.map((person) => ({
            value: person.id,
            label: `${person.last_name} ${person.first_name}${withProfession(person.profession_id)}`,
          }))}
        />
      )}

      <DateField
        control={form.control}
        label={t('appointment.label.date')}
        minimumDate={today}
        name="date"
        placeholder={t('appointment.placeholder.date')}
      />
      <DateField
        control={form.control}
        label={t('appointment.label.from')}
        mode="time"
        name="from"
        placeholder={t('appointment.placeholder.start')}
        onPicked={(from) => {
          // The end follows the start, 15 minutes later, but on the same day: past midnight (a start after 23:45)
          // the time would wrap to the early morning, before the start, and the form could never be sent
          const start = combine('01/01/2000', from);

          if (start) {
            const end = new Date(start.getTime() + DEFAULT_LENGTH_MINUTES * 60 * 1000);

            setValue('to', end.getDate() === start.getDate() ? formatTime(end) : LAST_MINUTE_OF_DAY, {
              shouldValidate: form.formState.isSubmitted,
            });
          }
        }}
      />
      <DateField
        control={form.control}
        label={t('appointment.label.to')}
        mode="time"
        name="to"
        placeholder={t('appointment.placeholder.end')}
      />

      <Box marginTop={10}>
        <Stack space={10}>
          <Button disabled={!canSync} title={t('common.submit')} onPress={() => submit()} />
          <Button title={t('common.cancel')} type="outline" onPress={() => router.back()} />
        </Stack>
      </Box>
    </MainScreen>
  );
}

function initialValues(
  appointment: Appointment | undefined,
  therapistId: number | null | undefined,
  hasPhcWorker: boolean,
  phcWorkers: { id: number }[],
): Partial<RequestValues> {
  if (appointment) {
    const start = fromUtc(appointment.start_date);
    const isPhcWorker = phcWorkers.some((worker) => worker.id === Number(appointment.therapist_id));

    return {
      type: appointment.type === 'in_person' ? 'in_person' : 'online',
      careProviderType: isPhcWorker ? 'phc_worker' : 'therapist',
      therapistId: Number(appointment.therapist_id),
      date: formatDate(start),
      from: formatTime(start),
      to: formatTime(fromUtc(appointment.end_date)),
    };
  }

  return {
    type: 'online',
    careProviderType: hasPhcWorker ? undefined : 'therapist',
    therapistId: hasPhcWorker ? undefined : (therapistId ?? undefined),
    date: formatDate(new Date()),
    from: '',
    to: '',
  };
}
