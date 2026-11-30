import { createSlice } from '@reduxjs/toolkit';

import { accountSwitched } from '@/store/account-slice';
import { therapistApi } from '@/store/api/therapist-api';
import type { PhcWorker, Therapist } from '@/types/therapist';

// Persisted: names and phone numbers of the user's care team are shown offline (Help, appointments, login)
type TherapistState = {
  therapists: Therapist[];
  // Patient: health workers from `/phc-workers`
  phcWorkers: PhcWorker[];
  // Patient: their own health workers (primary and supplementary)
  patientPhcWorkers: PhcWorker[];
  referralTherapists: Therapist[];
};

const initialState: TherapistState = {
  therapists: [],
  phcWorkers: [],
  patientPhcWorkers: [],
  referralTherapists: [],
};

export const therapistSlice = createSlice({
  name: 'therapist',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(accountSwitched, () => initialState)
      .addMatcher(therapistApi.endpoints.getTherapistsByIds.matchFulfilled, (state, { payload }) => {
        state.therapists = payload;
      })
      .addMatcher(therapistApi.endpoints.getPhcWorkers.matchFulfilled, (state, { payload }) => {
        state.phcWorkers = payload;
      })
      .addMatcher(therapistApi.endpoints.getPhcWorkersByIds.matchFulfilled, (state, { payload }) => {
        state.patientPhcWorkers = payload;
      })
      .addMatcher(therapistApi.endpoints.getReferralTherapists.matchFulfilled, (state, { payload }) => {
        state.referralTherapists = payload;
      });
  },
  selectors: {
    selectTherapists: (state) => state.therapists,
    selectPatientPhcWorkers: (state) => state.patientPhcWorkers,
    selectReferralTherapists: (state) => state.referralTherapists,
  },
});

export const { selectTherapists, selectPatientPhcWorkers, selectReferralTherapists } = therapistSlice.selectors;
