import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

import { patientApi } from '@/store/api/patient-api';
import { screeningQuestionnaireApi } from '@/store/api/screening-questionnaire-api';
import {
  OFFLINE_STATUS,
  type OfflineStatus,
  type OfflineSupplementaryRemoval,
  type PatientFilters,
  type PatientInput,
  type PhcWorkerPatient,
} from '@/types/patient';

// RFC 4122 v4 format; only needs to be unique on this device
const localUuid = () =>
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = (Math.random() * 16) | 0;

    return (char === 'x' ? random : (random & 0x3) | 0x8).toString(16);
  });

// Persisted: the health worker's patients, including ones created or edited offline that still have to be
// synced (see `patient-thunks.ts`), and pending supplementary invitations withdrawn offline
type PatientState = {
  patients: PhcWorkerPatient[];
  // Other health workers' patients not synced yet (signed in on this device before): kept out of the list, and
  // moved back once that worker's list loads, so a sign-in by someone else never loses them
  otherWorkersUnsynced: PhcWorkerPatient[];
  filters: PatientFilters;
  // `supplementary` transfers to delete once online, with who withdrew them (see `queue-owner.ts`)
  offlineRemovePendingSupplementary: OfflineSupplementaryRemoval[];
};

const initialState: PatientState = {
  patients: [],
  otherWorkersUnsynced: [],
  filters: {},
  offlineRemovePendingSupplementary: [],
};

const findPatient = (state: PatientState, id: number | string) => state.patients.find((patient) => patient.id === id);

export const patientSlice = createSlice({
  name: 'patient',
  initialState,
  reducers: {
    patientCreatedOffline: {
      reducer(state, action: PayloadAction<PhcWorkerPatient>) {
        state.patients.unshift(action.payload);
      },
      prepare: (patient: PatientInput & { phc_worker_id: number }) => ({
        payload: { ...patient, id: localUuid(), status: OFFLINE_STATUS.PENDING_CREATE } as PhcWorkerPatient,
      }),
    },
    // An offline edit replaces the local copy and moves it to the top. A patient not created on the server yet
    // stays `pending-create` (a fixed duplicate or refused create is retried as a create); anything else becomes
    // `pending-update`.
    patientUpdatedOffline(state, action: PayloadAction<{ id: number | string; patient: PatientInput }>) {
      const { id, patient } = action.payload;
      const existing = findPatient(state, id);

      if (!existing) {
        return;
      }

      const status = typeof existing.id === 'string' ? OFFLINE_STATUS.PENDING_CREATE : OFFLINE_STATUS.PENDING_UPDATE;

      state.patients = [
        { ...existing, ...patient, id, status, sync_error: undefined },
        ...state.patients.filter((item) => item.id !== id),
      ];
    },
    // After an online edit: show the new data right away (the list refetch follows)
    patientChanged(state, action: PayloadAction<{ id: number | string; patient: Partial<PatientInput> }>) {
      const existing = findPatient(state, action.payload.id);

      if (existing) {
        Object.assign(existing, action.payload.patient);
      }
    },
    patientStatusChanged(
      state,
      action: PayloadAction<{ id: number | string; status: OfflineStatus; syncError?: string }>,
    ) {
      const existing = findPatient(state, action.payload.id);

      if (existing) {
        existing.status = action.payload.status;
        existing.sync_error = action.payload.syncError;
      }
    },
    // A patient created offline now exists on the server: it takes the server id and keeps the local one as
    // `local_id` for screens still open with it. A list fetch during the sync may already hold the server copy,
    // which is dropped to avoid listing the patient twice.
    patientCreateSynced(state, action: PayloadAction<{ localId: string | number; id: number }>) {
      const { localId, id } = action.payload;

      state.patients = state.patients
        .filter((patient) => patient.id !== id)
        .map((patient) =>
          patient.id === localId
            ? { ...patient, id, local_id: String(localId), status: OFFLINE_STATUS.SUCCESS }
            : patient,
        );
    },
    pendingSupplementaryRemovedOffline(state, action: PayloadAction<OfflineSupplementaryRemoval>) {
      state.offlineRemovePendingSupplementary.push(action.payload);
    },
    // Only the removals that were sent leave the queue, so ones added during the sync are kept
    pendingSupplementaryRemovalsSynced(state, action: PayloadAction<number[]>) {
      state.offlineRemovePendingSupplementary = state.offlineRemovePendingSupplementary.filter(
        (item) => !action.payload.includes(item.transfer_id),
      );
    },
    filtersChanged(state, action: PayloadAction<PatientFilters>) {
      state.filters = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      .addMatcher(patientApi.endpoints.getPhcWorkerPatients.matchFulfilled, (state, action) => {
        const phcWorkerId = action.meta.arg.originalArgs;
        // Local copies that aren't synced (pending or duplicate): this worker's replace the server copies, other
        // workers' are set aside until they sign in again
        const unsynced = [...state.patients, ...state.otherWorkersUnsynced].filter(
          (patient) => patient.status && patient.status !== OFFLINE_STATUS.SUCCESS,
        );
        const needAction = unsynced.filter((patient) => patient.phc_worker_id === phcWorkerId);

        state.otherWorkersUnsynced = unsynced.filter((patient) => patient.phc_worker_id !== phcWorkerId);
        // Server copies keep the local id of a patient created offline (see `patientCreateSynced`)
        const localIds = new Map(
          state.patients.flatMap((patient) => (patient.local_id ? [[patient.id, patient.local_id] as const] : [])),
        );

        state.patients = [
          ...needAction,
          ...action.payload
            .filter((patient) => !needAction.some((local) => local.id === patient.id))
            .map((patient) => {
              const localId = localIds.get(patient.id);

              return localId ? { ...patient, local_id: localId } : patient;
            }),
        ];
      })
      .addMatcher(patientApi.endpoints.deletePatient.matchFulfilled, (state, action) => {
        state.patients = state.patients.filter((patient) => patient.id !== action.meta.arg.originalArgs);
      })
      // An interview sent for a patient marks the questionnaire as taken (the list shows it before the refetch)
      .addMatcher(screeningQuestionnaireApi.endpoints.submitInterview.matchFulfilled, (state, action) => {
        const { userId, questionnaireId } = action.meta.arg.originalArgs;
        const patient = findPatient(state, userId);

        if (patient && !patient.interviewed_questionnaires?.includes(questionnaireId)) {
          patient.interviewed_questionnaires = [...(patient.interviewed_questionnaires ?? []), questionnaireId];
        }
      });
  },
  selectors: {
    selectPhcWorkerPatients: (state) => state.patients,
    selectPatientFilters: (state) => state.filters,
    selectOfflineRemovePendingSupplementary: (state) => state.offlineRemovePendingSupplementary,
  },
});

export const {
  patientCreatedOffline,
  patientUpdatedOffline,
  patientChanged,
  patientStatusChanged,
  patientCreateSynced,
  pendingSupplementaryRemovedOffline,
  pendingSupplementaryRemovalsSynced,
  filtersChanged,
} = patientSlice.actions;
export const { selectPhcWorkerPatients, selectPatientFilters, selectOfflineRemovePendingSupplementary } =
  patientSlice.selectors;
