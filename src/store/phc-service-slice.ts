import { createSelector, createSlice } from '@reduxjs/toolkit';

import type { RootState } from '@/store';
import { accountSwitched } from '@/store/account-slice';
import { phcServiceApi } from '@/store/api/phc-service-api';
import { selectProfile } from '@/store/user-slice';
import type { PhcService } from '@/types/phc-service';
import type { PhcWorker } from '@/types/therapist';

// Persisted for offline use: the patient form shows the health worker's PHC service and offers its workers as
// supplementary health workers, and new patients carry the service's identity
type PhcServiceState = {
  phcServices: PhcService[];
  phcService: PhcService | null;
  phcWorkers: PhcWorker[];
};

const initialState: PhcServiceState = {
  phcServices: [],
  phcService: null,
  phcWorkers: [],
};

export const phcServiceSlice = createSlice({
  name: 'phcService',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(accountSwitched, (state) => {
        state.phcService = null;
        state.phcWorkers = [];
      })
      .addMatcher(phcServiceApi.endpoints.getPhcServices.matchFulfilled, (state, { payload }) => {
        state.phcServices = payload;
      })
      .addMatcher(phcServiceApi.endpoints.getPhcService.matchFulfilled, (state, { payload }) => {
        state.phcService = payload;
      })
      .addMatcher(phcServiceApi.endpoints.getPhcService.matchRejected, (state, action) => {
        // Keep the persisted service for the same id so it still shows offline; `condition` is a skipped
        // duplicate request, not a failure
        if (!action.meta.condition && state.phcService?.id !== action.meta.arg.originalArgs) {
          state.phcService = null;
        }
      })
      .addMatcher(phcServiceApi.endpoints.getPhcServiceWorkers.matchFulfilled, (state, { payload }) => {
        state.phcWorkers = payload;
      });
  },
  selectors: {
    selectPhcServices: (state) => state.phcServices,
    selectPhcService: (state) => state.phcService,
    selectPhcServiceWorkers: (state) => state.phcWorkers,
  },
});

export const { selectPhcService, selectPhcServiceWorkers } = phcServiceSlice.selectors;
const { selectPhcServices } = phcServiceSlice.selectors;

// From the persisted list, so it works offline
export const selectOwnPhcService = createSelector(
  [(state: RootState) => selectPhcServices(state), (state: RootState) => selectProfile(state)],
  (phcServices, profile) => phcServices.find((service) => service.id === profile?.phc_service_id),
);

// Sent with every new patient (`phc_service_identity`); empty when unknown
export const selectPhcServiceIdentity = (state: RootState) => selectOwnPhcService(state)?.identity ?? '';
