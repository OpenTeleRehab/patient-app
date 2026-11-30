import type { PatientAppointment, PhcAppointmentStatus, WorkerAppointment } from '@/types/phc-appointment';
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

export const isPastAppointment = (item: PhcAppointmentItem) => fromUtc(item.appointment.start_date) < new Date();

export const canEditPhcAppointment = (item: PhcAppointmentItem) => {
  const answer = item.kind === 'patient' ? item.appointment.patient_status : item.appointment.recipient_status;

  return !isPastAppointment(item) && answer !== 'accepted' && answer !== 'rejected';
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
