export const TRANSFER_STATUS = {
  INVITED: 'invited',
  ACCEPTED: 'accepted',
  DECLINED: 'declined',
} as const;

export type TransferStatus = (typeof TRANSFER_STATUS)[keyof typeof TRANSFER_STATUS];

type TransferTherapist = {
  id: number;
  first_name: string;
  last_name: string;
};

// A patient handed over between health workers (`lead`), or a pending supplementary health worker (`supplementary`)
export type Transfer = {
  id: number;
  patient_id: number;
  clinic_id?: number | null;
  from_therapist: TransferTherapist;
  from_therapist_id: number;
  // Null when that health worker was deleted
  to_therapist: TransferTherapist | null;
  to_therapist_id: number;
  therapist_type: 'lead' | 'supplementary';
  status: TransferStatus;
};

export type TransferInput = {
  patient_id: number;
  phc_service_id?: number | null;
  from_therapist_id: number;
  to_therapist_id: number;
  therapist_type: 'lead' | 'supplementary';
};
