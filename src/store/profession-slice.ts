import { createSlice } from '@reduxjs/toolkit';

import { professionApi } from '@/store/api/profession-api';
import type { Profession } from '@/types/profession';

// Persisted: chat rooms, appointments and the profile show profession names offline
type ProfessionState = {
  professions: Profession[];
};

const initialState: ProfessionState = {
  professions: [],
};

export const professionSlice = createSlice({
  name: 'profession',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder.addMatcher(professionApi.endpoints.getProfessions.matchFulfilled, (state, { payload }) => {
      state.professions = payload;
    });
  },
  selectors: {
    selectProfessions: (state) => state.professions,
  },
});

export const { selectProfessions } = professionSlice.selectors;
