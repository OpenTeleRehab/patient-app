import { createSlice } from '@reduxjs/toolkit';

import { accountSwitched } from '@/store/account-slice';
import { clinicApi } from '@/store/api/clinic-api';
import type { Clinic } from '@/types/clinic';

// Persisted: the Help page and login screen show the user's clinic offline
type ClinicState = {
  clinic: Clinic | null;
  clinics: Clinic[];
};

const initialState: ClinicState = {
  clinic: null,
  clinics: [],
};

export const clinicSlice = createSlice({
  name: 'clinic',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(accountSwitched, (state) => {
        state.clinic = null;
      })
      .addMatcher(clinicApi.endpoints.getClinic.matchFulfilled, (state, { payload }) => {
        state.clinic = payload;
      })
      .addMatcher(clinicApi.endpoints.getClinic.matchRejected, (state, action) => {
        // Keep the persisted clinic for the same id so it still shows offline; `condition` is a skipped
        // duplicate request, not a failure
        if (!action.meta.condition && state.clinic?.id !== action.meta.arg.originalArgs) {
          state.clinic = null;
        }
      })
      .addMatcher(clinicApi.endpoints.getClinics.matchFulfilled, (state, { payload }) => {
        state.clinics = payload;
      });
  },
  selectors: {
    selectClinic: (state) => state.clinic,
  },
});

export const { selectClinic } = clinicSlice.selectors;
