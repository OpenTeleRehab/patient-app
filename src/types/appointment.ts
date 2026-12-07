import type { PageInfo } from '@/store/api/base-query';

export type AppointmentStatus = 'invited' | 'accepted' | 'rejected' | 'cancelled';

// Dates are UTC `YYYY-MM-DD HH:mm:ss`
export type Appointment = {
  id: number;
  therapist_id: number;
  patient_id: number;
  start_date: string;
  end_date: string;
  created_at: string;
  therapist_status: AppointmentStatus;
  patient_status: AppointmentStatus;
  note?: string | null;
  created_by_therapist?: boolean | number;
  assistive_technology?: unknown;
  type?: string | null;
};

// What an appointment push says about it (`appointmentFromPush`)
export type PushedAppointment = Pick<
  Appointment,
  'id' | 'therapist_id' | 'patient_id' | 'start_date' | 'end_date' | 'therapist_status' | 'patient_status'
>;

// `patient`: between a patient and a health worker or therapist; `worker`: between two of those. They're on different
// services, so their ids overlap.
export type AppointmentRef = { kind: 'patient' | 'worker'; id: number };

export type AppointmentPages = {
  appointments: Appointment[];
  info: PageInfo;
};

// With `id`: a change to an existing appointment
export type AppointmentRequest = {
  id?: number | null;
  therapist_id: number;
  patient_id: number;
  // UTC `YYYY-MM-DD HH:mm:ss`
  start_date: string;
  end_date: string;
  type?: string | null;
};
