import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

import type { PhcAppointmentFilters } from '@/types/phc-appointment';

// Not persisted: a restart shows today's and upcoming appointments again
type PhcAppointmentState = {
  filters: PhcAppointmentFilters;
};

const initialState: PhcAppointmentState = {
  filters: {},
};

export const phcAppointmentSlice = createSlice({
  name: 'phcAppointment',
  initialState,
  reducers: {
    phcAppointmentFiltersChanged(state, action: PayloadAction<PhcAppointmentFilters>) {
      state.filters = action.payload;
    },
  },
  selectors: {
    selectPhcAppointmentFilters: (state) => state.filters,
  },
});

export const { phcAppointmentFiltersChanged } = phcAppointmentSlice.actions;
export const { selectPhcAppointmentFilters } = phcAppointmentSlice.selectors;
