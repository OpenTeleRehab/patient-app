import { formatUtcDateTime } from '@/store/api/date-params';
import type { AppointmentRef, AppointmentStatus, PushedAppointment } from '@/types/appointment';
import { fromUtc } from '@/utils/date';

// FCM data values are strings; the dates are UTC `YYYY-MM-DD HH:mm:ss`. The ids and statuses come from the patient
// service's pushes; the therapist service's (between health workers) have only `appointment_id`, and older servers
// send only the title and dates.
export type AppointmentPushData = {
  title?: string;
  start_date?: string;
  end_date?: string;
  appointment_id?: string;
  therapist_id?: string;
  patient_id?: string;
  therapist_status?: string;
  patient_status?: string;
};

const STATUSES: readonly string[] = ['invited', 'accepted', 'rejected', 'cancelled'] satisfies AppointmentStatus[];

const isStatus = (value: string | undefined): value is AppointmentStatus => !!value && STATUSES.includes(value);

const positiveId = (value: string | undefined) => {
  const number = Number(value);

  return Number.isInteger(number) && number > 0 ? number : undefined;
};

// The saved list has the API's `YYYY-MM-DD HH:mm:ss`; a push after the care team changed the time carries ISO 8601
// (`2026-11-03T09:36:00.000000Z`, the server's date object serialized)
const utcDateTime = (value: string | undefined) => {
  const date = value ? fromUtc(value) : undefined;

  return date && !Number.isNaN(date.getTime()) ? formatUtcDateTime(date) : undefined;
};

// The appointment tapping the notification opens; undefined for a cancelled one, which is no longer listed
export function appointmentRefFromPush(data: AppointmentPushData): AppointmentRef | undefined {
  const id = positiveId(data.appointment_id);

  if (!id || data.therapist_status === 'cancelled' || data.patient_status === 'cancelled') {
    return undefined;
  }

  return { kind: positiveId(data.patient_id) ? 'patient' : 'worker', id };
}

// Undefined when the push doesn't say enough to update the saved appointment
export function appointmentFromPush(data: AppointmentPushData): PushedAppointment | undefined {
  const id = positiveId(data.appointment_id);
  const therapistId = positiveId(data.therapist_id);
  const patientId = positiveId(data.patient_id);
  const start_date = utcDateTime(data.start_date);
  const end_date = utcDateTime(data.end_date);
  const { therapist_status, patient_status } = data;

  if (!id || !therapistId || !patientId || !start_date || !end_date) {
    return undefined;
  }

  if (!isStatus(therapist_status) || !isStatus(patient_status)) {
    return undefined;
  }

  return {
    id,
    therapist_id: therapistId,
    patient_id: patientId,
    start_date,
    end_date,
    therapist_status,
    patient_status,
  };
}
