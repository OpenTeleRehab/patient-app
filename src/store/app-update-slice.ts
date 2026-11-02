import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

type AppUpdateState = {
  // The required build number the user chose not to update to; asked again only for a newer one
  skippedBuildNumber: number | null;
};

const initialState: AppUpdateState = {
  skippedBuildNumber: null,
};

export const appUpdateSlice = createSlice({
  name: 'appUpdate',
  initialState,
  reducers: {
    updateSkipped(state, action: PayloadAction<number>) {
      state.skippedBuildNumber = action.payload;
    },
  },
  selectors: {
    selectSkippedBuildNumber: (state) => state.skippedBuildNumber,
  },
});

export const { updateSkipped } = appUpdateSlice.actions;
export const { selectSkippedBuildNumber } = appUpdateSlice.selectors;
