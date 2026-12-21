import type { Appointment } from '@/types/appointment';
import { fromUtc } from '@/utils/date';

// Answering, editing or cancelling an appointment means nothing once it has begun, and the servers refuse it
// (`error_message.appointment_started`)
export const hasStarted = (appointment: { start_date: string }, now = new Date()) =>
  fromUtc(appointment.start_date) <= now;

// An invitation from the care team, or the patient's own request whose time the care team changed: the server then
// sets the patient back to invited, and it only counts as accepted (and gets its reminder) once the patient accepts
// the new time. Accepting again isn't offered once accepted.
export const canAnswerInvitation = (appointment: Appointment, now = new Date()) =>
  !hasStarted(appointment, now) &&
  (appointment.created_by_therapist
    ? appointment.patient_status !== 'rejected'
    : appointment.therapist_status === 'accepted' && appointment.patient_status === 'invited');

export const canCancelRequest = (appointment: Appointment, now = new Date()) =>
  !appointment.created_by_therapist && !hasStarted(appointment, now);

export const canEditRequest = (appointment: Appointment, now = new Date()) =>
  canCancelRequest(appointment, now) &&
  appointment.therapist_status !== 'accepted' &&
  appointment.therapist_status !== 'rejected';
