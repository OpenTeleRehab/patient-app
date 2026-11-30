// Offline sync state; server copies have none. `duplicate-*` (phone number taken) and `rejected-*` (refused for
// another reason, see `sync_error`) are fixed by hand, not retried.
export const OFFLINE_STATUS = {
  SUCCESS: 'success',
  PENDING_CREATE: 'pending-create',
  PENDING_UPDATE: 'pending-update',
  DUPLICATE_CREATE: 'duplicate-create',
  DUPLICATE_UPDATE: 'duplicate-update',
  REJECTED_CREATE: 'rejected-create',
  REJECTED_UPDATE: 'rejected-update',
  // An interview not sent until its patient's duplicate is fixed
  USER_DUPLICATE: 'user-duplicate',
} as const;

export type OfflineStatus = (typeof OFFLINE_STATUS)[keyof typeof OFFLINE_STATUS];

export const TREATMENT_STATUS = {
  ONGOING: 'ongoing',
  PLANNED: 'planned',
  FINISHED: 'finished',
} as const;

export type TreatmentStatus = (typeof TREATMENT_STATUS)[keyof typeof TREATMENT_STATUS];

export const REFERRAL_STATUS = {
  INVITED: 'invited',
  ACCEPTED: 'accepted',
  DECLINED: 'declined',
} as const;

export type ReferralStatus = (typeof REFERRAL_STATUS)[keyof typeof REFERRAL_STATUS];

// Dates DD/MM/YYYY
export type PatientTreatmentPlan = {
  id: number;
  name?: string;
  start_date: string;
  end_date: string;
};

// Only the fields the app reads; the backend sends more
export type Patient = {
  id: number;
  identity: string;
  first_name: string;
  last_name: string;
  gender: string;
  phone: string;
  dial_code: string;
  date_of_birth: string | null;
  location?: string | null;
  note?: string | null;
  clinic_id?: number | null;
  country_id: number;
  region_id?: number | null;
  province_id?: number | null;
  phc_service_id?: number | null;
  enabled?: boolean | number;
  therapist_id?: number | null;
  phc_worker_id?: number | null;
  secondary_therapists?: number[];
  supplementary_phc_workers?: number[];
  referral_status?: string | null;
  referral_request_reason?: string | null;
  referral_reject_reason?: string | null;
  // `/patient/list-for-phc-worker` sends them without an id
  referral_therapists?: { id?: number; first_name: string; last_name: string; type: 'lead' | 'supplementary' }[] | null;
  interviewed_questionnaires?: number[];
  completed_percent?: number;
  // Pain reports over the threshold in the treatment plan
  total_pain_threshold?: number;
  // Plans covering today; upcoming: the next one not ended yet; last: the one that ends last
  ongoingTreatmentPlan?: PatientTreatmentPlan[];
  upcomingTreatmentPlan?: PatientTreatmentPlan | null;
  lastTreatmentPlan?: PatientTreatmentPlan | null;
  chat_user_id?: string | null;
  invited_appointment_count?: number;
  unread_appointment_count?: number;
};

export type PatientInput = Partial<Omit<Patient, 'id'>> & {
  first_name: string;
  last_name: string;
  // Including the dial code, e.g. `85512345678`
  phone: string;
  dial_code: string;
};

// Patients created offline have a local uuid `id` until the sync replaces it; `local_id` then keeps the uuid, so
// screens opened with it still find the patient.
export type PhcWorkerPatient = Omit<Patient, 'id'> & {
  id: number | string;
  status?: OfflineStatus;
  local_id?: string;
  // The server's message for `rejected-*`
  sync_error?: string;
};

export type OfflineSupplementaryRemoval = {
  transfer_id: number;
  // See `src/store/queue-owner.ts`
  owner_id?: number;
};

// Persisted with the keys users' saved filters already use; dates DD/MM/YYYY
export type PatientFilters = {
  first_name?: string;
  last_name?: string;
  date_of_birth_from?: string;
  date_of_birth_to?: string;
  treatment_status?: TreatmentStatus;
  referral_status?: ReferralStatus;
};
