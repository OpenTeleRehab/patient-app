import { createSlice } from '@reduxjs/toolkit';

import { provinceApi } from '@/store/api/province-api';
import type { Province } from '@/types/province';

// Persisted: the patient forms show province names offline
type ProvinceState = {
  provinces: Province[];
  provincesByUserCountry: Province[];
};

const initialState: ProvinceState = {
  provinces: [],
  provincesByUserCountry: [],
};

export const provinceSlice = createSlice({
  name: 'province',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addMatcher(provinceApi.endpoints.getProvinces.matchFulfilled, (state, { payload }) => {
        state.provinces = payload;
      })
      .addMatcher(provinceApi.endpoints.getProvincesByUserCountry.matchFulfilled, (state, { payload }) => {
        state.provincesByUserCountry = payload;
      });
  },
  selectors: {
    selectProvinces: (state) => state.provinces,
  },
});

export const { selectProvinces } = provinceSlice.selectors;
