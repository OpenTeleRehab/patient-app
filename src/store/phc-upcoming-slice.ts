import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

import { accountSwitched } from '@/store/account-slice';
import { phcAppointmentApi } from '@/store/api/phc-appointment-api';
import type { PushedAppointment } from '@/types/appointment';
import type {
  PatientAppointment,
  PhcAppointmentFilters,
  SavedPatientAppointment,
  SavedWorkerAppointment,
  WorkerAppointment,
} from '@/types/phc-appointment';

// A health worker's accepted appointments from now on (`approves` of the lists without a filter, which the server
// sends whole), saved for the reminders 10 minutes before: they're scheduled offline, signed out and with the app
// closed, when the lists can't load. The query cache isn't persisted.
type PhcUpcomingState = {
  withPatients: SavedPatientAppointment[];
  withWorkers: SavedWorkerAppointment[];
};

const initialState: PhcUpcomingState = {
  withPatients: [],
  withWorkers: [],
};

// A day chosen in the tab narrows the lists to it
const isUnfiltered = (filters: PhcAppointmentFilters | void) => !filters || Object.keys(filters).length === 0;

const name = (person: { first_name: string; last_name: string } | null | undefined) =>
  person ? { first_name: person.first_name, last_name: person.last_name } : null;

const savedPatientAppointment = (appointment: PatientAppointment): SavedPatientAppointment => ({
  id: appointment.id,
  therapist_id: appointment.therapist_id,
  patient_id: appointment.patient_id,
  start_date: appointment.start_date,
  end_date: appointment.end_date,
  therapist_status: appointment.therapist_status,
  patient_status: appointment.patient_status,
  patient: name(appointment.patient),
});

const savedWorkerAppointment = (appointment: WorkerAppointment): SavedWorkerAppointment => ({
  id: appointment.id,
  requester_id: appointment.requester_id,
  recipient_id: appointment.recipient_id,
  start_date: appointment.start_date,
  end_date: appointment.end_date,
  requester_status: appointment.requester_status,
  recipient_status: appointment.recipient_status,
  requester: name(appointment.requester),
  recipient: name(appointment.recipient),
});

export const phcUpcomingSlice = createSlice({
  name: 'phcUpcoming',
  initialState,
  reducers: {
    // A patient service push about one of the health worker's appointments with a patient (the patient accepted,
    // declined or cancelled it, maybe with the app closed): the saved one follows it until the next list load. Not
    // added when missing (the push has no patient name): the lists list one once the health worker has accepted it,
    // which they did here (and reloaded) or on another device (then it's added at the next load here).
    phcPatientAppointmentPushed: (state, { payload }: PayloadAction<PushedAppointment>) => {
      const saved = state.withPatients.find((appointment) => appointment.id === payload.id);

      if (saved) {
        Object.assign(saved, payload);
      }
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(accountSwitched, () => initialState)
      .addMatcher(phcAppointmentApi.endpoints.getPatientAppointments.matchFulfilled, (state, action) => {
        if (isUnfiltered(action.meta.arg.originalArgs)) {
          state.withPatients = action.payload.approves.map(savedPatientAppointment);
        }
      })
      .addMatcher(phcAppointmentApi.endpoints.getWorkerAppointments.matchFulfilled, (state, action) => {
        if (isUnfiltered(action.meta.arg.originalArgs)) {
          state.withWorkers = action.payload.approves.map(savedWorkerAppointment);
        }
      });
  },
  selectors: {
    selectPhcUpcomingWithPatients: (state) => state.withPatients,
    selectPhcUpcomingWithWorkers: (state) => state.withWorkers,
  },
});

export const { phcPatientAppointmentPushed } = phcUpcomingSlice.actions;

export const { selectPhcUpcomingWithPatients, selectPhcUpcomingWithWorkers } = phcUpcomingSlice.selectors;
