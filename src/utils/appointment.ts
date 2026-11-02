import type { Appointment } from '@/types/appointment';

// An invitation from the care team, or the patient's own request whose time the care team changed: the server then
// sets the patient back to invited, and it only counts as accepted (and gets its reminder) once the patient accepts
// the new time. Accepting again isn't offered once accepted.
export const canAnswerInvitation = (appointment: Appointment) =>
  appointment.created_by_therapist
    ? appointment.patient_status !== 'rejected'
    : appointment.therapist_status === 'accepted' && appointment.patient_status === 'invited';

export const canEditRequest = (appointment: Appointment) =>
  !appointment.created_by_therapist &&
  appointment.therapist_status !== 'accepted' &&
  appointment.therapist_status !== 'rejected';
