import { createSlice } from '@reduxjs/toolkit';

import { countryApi } from '@/store/api/country-api';
import type { Country } from '@/types/country';

// Persisted: needed offline (patient forms) and for the `country` request header
type CountryState = {
  countries: Country[];
  definedCountries: Country[];
};

const initialState: CountryState = {
  countries: [],
  definedCountries: [],
};

export const countrySlice = createSlice({
  name: 'country',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addMatcher(countryApi.endpoints.getCountries.matchFulfilled, (state, { payload }) => {
        state.countries = payload;
      })
      .addMatcher(countryApi.endpoints.getDefinedCountries.matchFulfilled, (state, { payload }) => {
        state.definedCountries = payload;
      });
  },
  selectors: {
    selectCountries: (state) => state.countries,
    selectDefinedCountries: (state) => state.definedCountries,
  },
});

export const { selectCountries, selectDefinedCountries } = countrySlice.selectors;
