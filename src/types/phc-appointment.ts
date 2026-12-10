// Dates are UTC `YYYY-MM-DD HH:mm:ss`

export type PhcAppointmentStatus = 'invited' | 'accepted' | 'rejected' | 'cancelled' | 'updated';

type UserSummary = { id: number; first_name: string; last_name: string };

export type PatientAppointment = {
  id: number;
  therapist_id: number;
  patient_id: number;
  start_date: string;
  end_date: string;
  created_at: string;
  patient?: (UserSummary & Record<string, unknown>) | null;
  therapist_status: PhcAppointmentStatus;
  patient_status: PhcAppointmentStatus;
  note?: string | null;
  created_by_therapist?: boolean | number;
  type?: string | null;
};

export type WorkerAppointment = {
  id: number;
  requester_id: number;
  recipient_id: number;
  start_date: string;
  end_date: string;
  created_at: string;
  recipient: UserSummary;
  requester: UserSummary;
  requester_status: PhcAppointmentStatus;
  recipient_status: PhcAppointmentStatus;
  note?: string | null;
  with_user_type?: string;
  type?: string | null;
};

export type PhcAppointmentList<T> = {
  // Accepted ones, from `now` on (or within the selected day)
  approves: T[];
  newAppointments: T[];
  // Marked read once shown
  unreadAppointments: T[];
  upcomingAppointments: number;
  calendarData?: unknown[];
};

// Empty: today's and upcoming appointments
export type PhcAppointmentFilters = {
  // `DD/MM/YYYY` (UTC)
  date?: string;
  now?: string;
  selected_from_date?: string | null;
  selected_to_date?: string | null;
};

export type PatientAppointmentPayload = {
  patient_id: number;
  therapist_id: number;
  // UTC `YYYY-MM-DD HH:mm:ss`
  from: string;
  to: string;
  note?: string | null;
  type?: string | null;
};

export type WorkerAppointmentPayload = {
  recipient_id: number;
  from: string;
  to: string;
  note?: string | null;
  type?: string | null;
};

type PersonName = Pick<UserSummary, 'first_name' | 'last_name'>;

// What the reminders need of a health worker's accepted appointments (`phcUpcoming`, persisted)
export type SavedPatientAppointment = Pick<
  PatientAppointment,
  'id' | 'therapist_id' | 'patient_id' | 'start_date' | 'end_date' | 'therapist_status' | 'patient_status'
> & { patient?: PersonName | null };

export type SavedWorkerAppointment = Pick<
  WorkerAppointment,
  'id' | 'requester_id' | 'recipient_id' | 'start_date' | 'end_date' | 'requester_status' | 'recipient_status'
> & { requester?: PersonName | null; recipient?: PersonName | null };
