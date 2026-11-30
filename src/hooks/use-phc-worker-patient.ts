import { useAppSelector } from '@/store/hooks';
import { selectPhcWorkerPatients } from '@/store/patient-slice';

// The route id is a server id or the local uuid of a patient created offline. After the sync gives it a server id,
// the uuid still finds it (`local_id`), so screens opened before (an interview in progress) keep their patient.
export function usePhcWorkerPatient(patientId: string | undefined) {
  const patients = useAppSelector(selectPhcWorkerPatients);

  return patientId === undefined
    ? undefined
    : patients.find((patient) => String(patient.id) === patientId || patient.local_id === patientId);
}
