import { zodResolver } from '@hookform/resolvers/zod';
import { skipToken } from '@reduxjs/toolkit/query/react';
import { Button, CheckBox, useTheme } from '@rneui/themed';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { type FieldValues, useController, useForm, useFormState, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { z } from 'zod';

import { DateField } from '@/components/date-field';
import { EmptyState } from '@/components/empty-state';
import { FieldLabel } from '@/components/field-label';
import { FormSelectField } from '@/components/form-select-field';
import { Box, Inline, Stack } from '@/components/layout';
import { MainScreen } from '@/components/main-screen';
import { TextField } from '@/components/text-field';
import { alert } from '@/confirm';
import { RadioIcons } from '@/constants/rneui';
import { getErrorMessage, isRejectedByServer } from '@/errors/api-error-message';
import { type FormFieldProps, useTextFieldController } from '@/forms/use-text-field-controller';
import { useUnsavedChanges } from '@/hooks/use-unsaved-changes';
import { allowExactAppointmentReminders } from '@/notifications/appointment-reminder-scheduler';
import { useCanSync } from '@/session/use-session';
import { formatUtcDateTime } from '@/store/api/date-params';
import {
  useCreatePatientAppointmentMutation,
  useCreateWorkerAppointmentMutation,
  useGetPatientAppointmentsQuery,
  useGetWorkerAppointmentsQuery,
  useUpdatePatientAppointmentMutation,
  useUpdateWorkerAppointmentMutation,
} from '@/store/api/phc-appointment-api';
import { useGetPhcServiceWorkersQuery } from '@/store/api/phc-service-api';
import { useGetProfessionsQuery } from '@/store/api/profession-api';
import { useGetReferralTherapistsQuery } from '@/store/api/therapist-api';
import { useAppSelector } from '@/store/hooks';
import { selectPhcWorkerPatients } from '@/store/patient-slice';
import { selectPhcAppointmentFilters } from '@/store/phc-appointment-slice';
import { selectPhcServiceWorkers } from '@/store/phc-service-slice';
import { selectProfessions } from '@/store/profession-slice';
import { selectReferralTherapists } from '@/store/therapist-slice';
import { selectProfile } from '@/store/user-slice';
import { toast } from '@/toast';
import { formatDate, formatTime, fromUtc, parseDate } from '@/utils/date';
import { type PhcAppointmentItem, recipientTypeOf } from '@/utils/phc-appointment';

const combine = (date: string, time: string) => {
  const day = parseDate(date);
  const [hours, minutes] = time.split(':').map(Number);

  if (!day || Number.isNaN(hours)) {
    return undefined;
  }

  day.setHours(hours, minutes, 0, 0);
  return day;
};

const formSchema = z
  .object({
    type: z.enum(['online', 'in_person'], { message: 'error.message.phc.appointment.type.required' }),
    recipientType: z.enum(['patient', 'phc_worker', 'therapist'], {
      message: 'error.message.phc.appointment.recipient_type.required',
    }),
    // Its own message too: zod's default type error is English (the person missing is reported below)
    personId: z.number({ message: 'error.message.phc.appointment.patient.required' }).optional(),
    date: z.string().min(1, 'error.message.phc.appointment.date.required'),
    from: z.string().min(1, 'error.message.phc.appointment.from.required'),
    to: z.string().min(1, 'error.message.phc.appointment.to.required'),
    note: z.string(),
  })
  .superRefine((values, context) => {
    if (values.personId === undefined) {
      context.addIssue({
        code: 'custom',
        path: ['personId'],
        message: `error.message.phc.appointment.${values.recipientType}.required`,
      });
    }

    const start = combine(values.date, values.from);
    const end = combine(values.date, values.to);

    if (start && start < new Date()) {
      context.addIssue({
        code: 'custom',
        path: ['from'],
        message: 'error.message.phc.appointment.from.validate.error',
      });
    }

    if (start && end && end <= start) {
      context.addIssue({ code: 'custom', path: ['to'], message: 'error.message.phc.appointment.to.validate.error' });
    }
  });

type FormValues = z.input<typeof formSchema>;

const DEFAULT_LENGTH_MINUTES = 15;
// Appointments end on the day they start
const LAST_MINUTE_OF_DAY = '23:59';

export default function PhcAppointmentFormScreen() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const params = useLocalSearchParams<{ kind?: 'patient' | 'worker'; id?: string }>();
  const filters = useAppSelector(selectPhcAppointmentFilters);

  // The appointment to edit, from the lists the tab loaded (same filters, so normally already cached)
  const withPatients = useGetPatientAppointmentsQuery(params.kind === 'patient' ? filters : skipToken);
  const withWorkers = useGetWorkerAppointmentsQuery(params.kind === 'worker' ? filters : skipToken);
  const id = Number(params.id);
  const findIn = <T extends { id: number }>(list?: { approves: T[]; newAppointments: T[] }) =>
    list ? [...list.approves, ...list.newAppointments].find((appointment) => appointment.id === id) : undefined;
  const patientAppointment = params.kind === 'patient' ? findIn(withPatients.data) : undefined;
  const workerAppointment = params.kind === 'worker' ? findIn(withWorkers.data) : undefined;
  const editing: PhcAppointmentItem | undefined = patientAppointment
    ? { kind: 'patient', appointment: patientAppointment }
    : workerAppointment
      ? { kind: 'worker', appointment: workerAppointment }
      : undefined;

  // An edit whose appointment isn't loaded (yet) never falls back to creating a new one: it waits for the list, or
  // says it's not there (e.g. offline with nothing cached, or it was deleted)
  if (params.id && !editing) {
    const list = params.kind === 'patient' ? withPatients : withWorkers;

    return (
      <MainScreen title={t('phc.appointment.edit')} onBack={() => router.back()}>
        {list.isFetching ? (
          <ActivityIndicator color={theme.colors.primary} size="large" />
        ) : (
          <EmptyState icon="event-busy" title={t('common.no_data')} />
        )}
      </MainScreen>
    );
  }

  // Keyed by the appointment, so the form's default values are the loaded appointment's
  return <PhcAppointmentForm key={editing ? `${editing.kind}-${editing.appointment.id}` : 'new'} editing={editing} />;
}

function PhcAppointmentForm({ editing }: { editing: PhcAppointmentItem | undefined }) {
  const { t } = useTranslation();
  const canSync = useCanSync();
  const profile = useAppSelector(selectProfile);
  const patients = useAppSelector(selectPhcWorkerPatients);
  const phcWorkers = useAppSelector(selectPhcServiceWorkers);
  const therapists = useAppSelector(selectReferralTherapists);
  const professions = useAppSelector(selectProfessions);

  useGetPhcServiceWorkersQuery(
    canSync && profile?.phc_service_id ? { phc_service_id: profile.phc_service_id } : skipToken,
  );

  useGetReferralTherapistsQuery(canSync ? undefined : skipToken);
  useGetProfessionsQuery(canSync && profile ? profile.country_id : skipToken);

  const [createPatient] = useCreatePatientAppointmentMutation();
  const [updatePatient] = useUpdatePatientAppointmentMutation();
  const [createWorker] = useCreateWorkerAppointmentMutation();
  const [updateWorker] = useUpdateWorkerAppointmentMutation();

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    mode: 'onTouched',
    defaultValues: initialValues(editing),
  });
  const { isDirty } = useFormState({ control: form.control });
  const leave = useUnsavedChanges(isDirty, {
    title: t(editing ? 'phc.appointment.edit' : 'phc.appointment.create'),
  });
  const recipientType = useWatch({ control: form.control, name: 'recipientType' });
  const { setValue } = form;
  const isEditing = !!editing;

  // Another kind of recipient: the person chosen before isn't one of them
  useEffect(() => {
    if (!isEditing) {
      setValue('personId', undefined);
    }
  }, [recipientType, isEditing, setValue]);

  const { field: typeField } = useController({ control: form.control, name: 'type' });

  const withProfession = (professionId?: number | null) => {
    const name = professions.find((profession) => profession.id === professionId)?.name;

    return name ? ` - ${name}` : '';
  };

  const people =
    recipientType === 'patient'
      ? // Only patients the server knows: one created offline has a local id until it's synced, and can't be booked
        patients
          .filter((patient) => typeof patient.id === 'number')
          .map((patient) => ({ value: patient.id, label: `${patient.last_name} ${patient.first_name}` }))
      : (recipientType === 'therapist' ? therapists : phcWorkers.filter((worker) => worker.id !== profile?.id)).map(
          (person) => ({
            value: person.id,
            label: `${person.last_name} ${person.first_name}${withProfession(person.profession_id)}`,
          }),
        );

  const submit = form.handleSubmit(async (values) => {
    const start = combine(values.date, values.from);
    const end = combine(values.date, values.to);

    if (!start || !end || !profile || values.personId === undefined) {
      return;
    }

    const common = {
      from: formatUtcDateTime(start),
      to: formatUtcDateTime(end),
      note: values.note.trim() || null,
      type: values.type,
    };

    try {
      if (values.recipientType === 'patient') {
        const body = { ...common, patient_id: values.personId, therapist_id: profile.id };

        await (editing ? updatePatient({ id: editing.appointment.id, ...body }) : createPatient(body)).unwrap();
      } else {
        const body = { ...common, recipient_id: values.personId };

        await (editing ? updateWorker({ id: editing.appointment.id, ...body }) : createWorker(body)).unwrap();
      }
    } catch (error) {
      // A refusal's message is a translation key (e.g. an overlapping appointment)
      await alert({
        variant: 'error',
        title: t(editing ? 'phc.appointment.edit' : 'phc.appointment.create'),
        message: isRejectedByServer(error) && error.message ? t(error.message) : getErrorMessage(error),
      });

      return;
    }

    toast.success(t(editing ? 'phc.appointment.message.update_success' : 'phc.appointment.message.create_success'));
    leave(() => router.back());
    // Once accepted, its reminder 10 minutes before has to come on time
    allowExactAppointmentReminders();
  });

  const today = new Date();

  today.setHours(0, 0, 0, 0);

  return (
    <MainScreen title={t(editing ? 'phc.appointment.edit' : 'phc.appointment.create')} onBack={() => router.back()}>
      <Box marginBottom={12}>
        <FieldLabel>{t('appointment.type')}</FieldLabel>
        <View accessibilityLabel={t('appointment.type')} accessibilityRole="radiogroup">
          <Inline wrap space={10}>
            {(['online', 'in_person'] as const).map((type) => (
              <CheckBox
                key={type}
                accessibilityRole="radio"
                accessibilityState={{ checked: typeField.value === type }}
                checked={typeField.value === type}
                {...RadioIcons}
                containerStyle={styles.choice}
                title={t(`appointment.type.${type}`)}
                onPress={() => typeField.onChange(type)}
              />
            ))}
          </Inline>
        </View>
      </Box>

      <FormSelectField
        control={form.control}
        disabled={!!editing}
        label={t('phc.appointment.appointment_with')}
        name="recipientType"
        options={(['patient', 'phc_worker', 'therapist'] as const).map((value) => ({
          value,
          label: t(`phc.appointment.${value}`),
        }))}
        placeholder={t('phc.appointment.recipient_type.placeholder')}
      />
      {!!recipientType && (
        <FormSelectField
          control={form.control}
          disabled={!!editing}
          label={t(`phc.appointment.${recipientType}`)}
          name="personId"
          options={people}
          placeholder={t(`phc.appointment.${recipientType}.placeholder`)}
        />
      )}

      <DateField
        control={form.control}
        label={t('phc.appointment.date')}
        minimumDate={today}
        name="date"
        placeholder={t('phc.appointment.date.placeholder')}
      />
      <DateField
        control={form.control}
        label={t('phc.appointment.from')}
        mode="time"
        name="from"
        placeholder={t('phc.appointment.from.placeholder')}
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
        label={t('phc.appointment.to')}
        mode="time"
        name="to"
        placeholder={t('phc.appointment.to.placeholder')}
      />
      <NoteField control={form.control} name="note" />

      <Box marginTop={10}>
        <Stack space={10}>
          <Button disabled={!canSync} title={t('common.submit')} onPress={() => submit()} />
          <Button title={t('common.cancel')} type="outline" onPress={() => router.back()} />
        </Stack>
      </Box>
    </MainScreen>
  );
}

function NoteField<T extends FieldValues>(props: FormFieldProps<T>) {
  const { t } = useTranslation();

  return (
    <TextField
      {...useTextFieldController(props)}
      multiline
      label={t('phc.appointment.note')}
      maxLength={255}
      placeholder={t('phc.appointment.note.placeholder')}
    />
  );
}

function initialValues(item: PhcAppointmentItem | undefined): Partial<FormValues> {
  if (!item) {
    // Every field is listed, also the empty ones: a missing key makes react-hook-form report an untouched form as dirty
    return {
      type: 'online',
      recipientType: undefined,
      personId: undefined,
      date: formatDate(new Date()),
      from: '',
      to: '',
      note: '',
    };
  }

  const { appointment } = item;
  const start = fromUtc(appointment.start_date);

  return {
    type: appointment.type === 'in_person' ? 'in_person' : 'online',
    recipientType: recipientTypeOf(item),
    personId: item.kind === 'patient' ? item.appointment.patient_id : item.appointment.recipient_id,
    date: formatDate(start),
    from: formatTime(start),
    to: formatTime(fromUtc(appointment.end_date)),
    note: appointment.note ?? '',
  };
}

const styles = StyleSheet.create({
  // The theme draws checkboxes without padding; this keeps the 44 px touch target
  choice: {
    justifyContent: 'center',
    minHeight: 44,
  },
});
