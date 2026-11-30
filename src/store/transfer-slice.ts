import { createSlice } from '@reduxjs/toolkit';

import { accountSwitched } from '@/store/account-slice';
import { patientApi } from '@/store/api/patient-api';
import { transferApi } from '@/store/api/transfer-api';
import type { Transfer } from '@/types/transfer';

// Persisted: the patient form lists pending supplementary health workers offline, and the Transfers tab
// shows the last known invitations
type TransferState = {
  transfers: Transfer[];
};

const initialState: TransferState = {
  transfers: [],
};

export const transferSlice = createSlice({
  name: 'transfer',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(accountSwitched, () => initialState)
      .addMatcher(transferApi.endpoints.getTransfers.matchFulfilled, (state, { payload }) => {
        state.transfers = payload;
      })
      // A withdrawn invitation leaves the list before the reload
      .addMatcher(patientApi.endpoints.deletePendingSupplementary.matchFulfilled, (state, action) => {
        state.transfers = state.transfers.filter((transfer) => transfer.id !== action.meta.arg.originalArgs);
      });
  },
  selectors: {
    selectTransfers: (state) => state.transfers,
  },
});

export const { selectTransfers } = transferSlice.selectors;
