import { useLocalSearchParams } from 'expo-router';

import { PatientForm } from '@/components/patients/patient-form';
import { usePhcWorkerPatient } from '@/hooks/use-phc-worker-patient';

// Keyed by the patient, so the form starts from their saved data
export default function EditPatientScreen() {
  const { patientId } = useLocalSearchParams<{ patientId: string }>();
  const patient = usePhcWorkerPatient(patientId);

  return patient ? <PatientForm key={String(patient.id)} patient={patient} /> : null;
}
