import {
  OFFLINE_STATUS,
  type PatientFilters,
  type PatientTreatmentPlan,
  type PhcWorkerPatient,
  TREATMENT_STATUS,
  type TreatmentStatus,
} from '@/types/patient';
import { formatDate, parseDate } from '@/utils/date';

export const isDuplicatePatient = (patient: PhcWorkerPatient) =>
  patient.status === OFFLINE_STATUS.DUPLICATE_CREATE || patient.status === OFFLINE_STATUS.DUPLICATE_UPDATE;

export const isRejectedPatient = (patient: PhcWorkerPatient) =>
  patient.status === OFFLINE_STATUS.REJECTED_CREATE || patient.status === OFFLINE_STATUS.REJECTED_UPDATE;

// The health worker fixes it in the form, and saving there tries again
export const needsSyncFix = (patient: PhcWorkerPatient) => isDuplicatePatient(patient) || isRejectedPatient(patient);

export const currentTreatmentPlan = (patient: PhcWorkerPatient): PatientTreatmentPlan | null =>
  patient.ongoingTreatmentPlan?.[0] ?? patient.upcomingTreatmentPlan ?? patient.lastTreatmentPlan ?? null;

export function treatmentStatus(plan: PatientTreatmentPlan | null): TreatmentStatus | null {
  const start = parseDate(plan?.start_date);
  const end = parseDate(plan?.end_date);

  if (!start || !end) {
    return null;
  }

  const today = new Date();

  today.setHours(0, 0, 0, 0);
  if (start <= today && end >= today) {
    return TREATMENT_STATUS.ONGOING;
  }

  return start > today ? TREATMENT_STATUS.PLANNED : TREATMENT_STATUS.FINISHED;
}

// Server copies send `YYYY-MM-DD HH:mm:ss`, offline ones keep the form's DD/MM/YYYY
export function formatBirthDate(value?: string | null) {
  const date = parseDate(value);

  return date ? formatDate(date) : '';
}

const startOfDay = (value: string) => parseDate(value);
const endOfDay = (value: string) => {
  const date = parseDate(value);

  date?.setHours(23, 59, 59, 999);
  return date;
};

export function filterPatients(patients: PhcWorkerPatient[], filters: PatientFilters) {
  // Trimmed here too, for filters saved untrimmed by earlier versions
  const firstName = filters.first_name?.trim().toLowerCase();
  const lastName = filters.last_name?.trim().toLowerCase();
  const from = filters.date_of_birth_from ? startOfDay(filters.date_of_birth_from) : undefined;
  const to = filters.date_of_birth_to ? endOfDay(filters.date_of_birth_to) : undefined;

  return patients.filter((patient) => {
    if (firstName && !patient.first_name.trim().toLowerCase().includes(firstName)) {
      return false;
    }

    if (lastName && !patient.last_name.trim().toLowerCase().includes(lastName)) {
      return false;
    }

    if (from || to) {
      const birthDate = parseDate(patient.date_of_birth);

      if (!birthDate || (from && birthDate < from) || (to && birthDate > to)) {
        return false;
      }
    }

    if (filters.treatment_status && treatmentStatus(currentTreatmentPlan(patient)) !== filters.treatment_status) {
      return false;
    }

    if (filters.referral_status && patient.referral_status !== filters.referral_status) {
      return false;
    }

    return true;
  });
}

export const hasPatientFilters = (filters: PatientFilters) => Object.keys(filters).length > 0;
