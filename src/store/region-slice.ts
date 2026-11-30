import { createSlice } from '@reduxjs/toolkit';

import { regionApi } from '@/store/api/region-api';
import type { Region } from '@/types/region';

// Persisted: the patient forms show region names offline
type RegionState = {
  regions: Region[];
};

const initialState: RegionState = {
  regions: [],
};

export const regionSlice = createSlice({
  name: 'region',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder.addMatcher(regionApi.endpoints.getRegions.matchFulfilled, (state, { payload }) => {
      state.regions = payload;
    });
  },
  selectors: {
    selectRegions: (state) => state.regions,
  },
});

export const { selectRegions } = regionSlice.selectors;
