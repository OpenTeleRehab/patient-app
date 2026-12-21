import type {
  PatientAppointment,
  PhcAppointmentStatus,
  SavedPatientAppointment,
  SavedWorkerAppointment,
  WorkerAppointment,
} from '@/types/phc-appointment';
import { hasStarted } from '@/utils/appointment';
import type { ReminderAppointment } from '@/utils/appointment-reminders';
import { fromUtc } from '@/utils/date';

// Patient appointments (`/appointment`) and ones with other workers (`/appointments`) have different fields and
// endpoints, so each item keeps which one it is
export type PhcAppointmentItem =
  { kind: 'patient'; appointment: PatientAppointment } | { kind: 'worker'; appointment: WorkerAppointment };

type RecipientType = 'patient' | 'phc_worker' | 'therapist';

const statuses = (item: PhcAppointmentItem): PhcAppointmentStatus[] =>
  item.kind === 'patient'
    ? [item.appointment.therapist_status, item.appointment.patient_status]
    : [item.appointment.requester_status, item.appointment.recipient_status];

export const phcAppointmentStatus = (item: PhcAppointmentItem): 'pending' | 'declined' | 'accepted' => {
  const all = statuses(item);

  if (all.includes('invited')) {
    return 'pending';
  }

  return all.includes('rejected') ? 'declined' : 'accepted';
};

// Made by the health worker (edit, cancel) rather than received (accept, decline)
export const isOwnAppointment = (item: PhcAppointmentItem, userId: number | undefined) =>
  item.kind === 'patient' ? !!item.appointment.created_by_therapist : item.appointment.requester_id === userId;

export const ownStatus = (item: PhcAppointmentItem, userId: number | undefined) =>
  item.kind === 'patient'
    ? item.appointment.therapist_status
    : isOwnAppointment(item, userId)
      ? item.appointment.requester_status
      : item.appointment.recipient_status;

export const isPastAppointment = (item: PhcAppointmentItem, now = new Date()) => hasStarted(item.appointment, now);

export const canEditPhcAppointment = (item: PhcAppointmentItem, now = new Date()) => {
  const answer = item.kind === 'patient' ? item.appointment.patient_status : item.appointment.recipient_status;

  return !isPastAppointment(item, now) && answer !== 'accepted' && answer !== 'rejected';
};

export const recipientTypeOf = (item: PhcAppointmentItem): RecipientType =>
  item.kind === 'patient' ? 'patient' : item.appointment.with_user_type === 'therapist' ? 'therapist' : 'phc_worker';

export const otherPersonName = (item: PhcAppointmentItem, userId: number | undefined) => {
  const person =
    item.kind === 'patient'
      ? item.appointment.patient
      : isOwnAppointment(item, userId)
        ? item.appointment.recipient
        : item.appointment.requester;

  return person ? `${person.last_name} ${person.first_name}` : '';
};

export const sortByStart = (a: PhcAppointmentItem, b: PhcAppointmentItem) =>
  fromUtc(a.appointment.start_date).getTime() - fromUtc(b.appointment.start_date).getTime();

const fullName = (person: { first_name: string; last_name: string } | null | undefined) =>
  person ? `${person.last_name} ${person.first_name}` : '';

// The saved accepted appointments (`phcUpcoming`) the health worker `userId` takes part in: on a shared phone they may
// still be the previous health worker's until this one's lists load
export function phcReminderAppointments(
  withPatients: SavedPatientAppointment[],
  withWorkers: SavedWorkerAppointment[],
  userId: number,
): ReminderAppointment[] {
  const patientAppointments = withPatients
    .filter((appointment) => appointment.therapist_id === userId)
    .map((appointment): ReminderAppointment => ({
      kind: 'patient',
      id: appointment.id,
      start_date: appointment.start_date,
      end_date: appointment.end_date,
      isAccepted: appointment.therapist_status === 'accepted' && appointment.patient_status === 'accepted',
      withName: fullName(appointment.patient),
    }));
  const workerAppointments = withWorkers
    .filter((appointment) => appointment.requester_id === userId || appointment.recipient_id === userId)
    .map((appointment): ReminderAppointment => ({
      kind: 'worker',
      id: appointment.id,
      start_date: appointment.start_date,
      end_date: appointment.end_date,
      isAccepted: appointment.requester_status === 'accepted' && appointment.recipient_status === 'accepted',
      withName: fullName(appointment.requester_id === userId ? appointment.recipient : appointment.requester),
    }));

  return [...patientAppointments, ...workerAppointments];
}
