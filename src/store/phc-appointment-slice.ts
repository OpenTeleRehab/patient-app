import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

import type { AppointmentRef } from '@/types/appointment';
import type { PhcAppointmentFilters } from '@/types/phc-appointment';

// `at`: when the notification was tapped. The tab only looks for it in lists requested since, as an older copy may
// have it in the other list (a request the push says was just accepted).
export type PhcAppointmentTarget = AppointmentRef & { at: number };

// Not persisted: a restart shows today's and upcoming appointments again
type PhcAppointmentState = {
  filters: PhcAppointmentFilters;
  // From a tapped notification: the tab shows it once its lists have it, until it's left
  target: PhcAppointmentTarget | null;
};

const initialState: PhcAppointmentState = {
  filters: {},
  target: null,
};

export const phcAppointmentSlice = createSlice({
  name: 'phcAppointment',
  initialState,
  reducers: {
    phcAppointmentFiltersChanged(state, action: PayloadAction<PhcAppointmentFilters>) {
      state.filters = action.payload;
    },
    // Another day may be chosen, whose lists wouldn't have it
    phcAppointmentTargeted: {
      reducer(state, action: PayloadAction<PhcAppointmentTarget>) {
        state.filters = {};
        state.target = action.payload;
      },
      prepare: (appointment: AppointmentRef) => ({ payload: { ...appointment, at: Date.now() } }),
    },
    phcAppointmentTargetCleared(state) {
      state.target = null;
    },
  },
  selectors: {
    selectPhcAppointmentFilters: (state) => state.filters,
    selectPhcAppointmentTarget: (state) => state.target,
  },
});

export const { phcAppointmentFiltersChanged, phcAppointmentTargeted, phcAppointmentTargetCleared } =
  phcAppointmentSlice.actions;
export const { selectPhcAppointmentFilters, selectPhcAppointmentTarget } = phcAppointmentSlice.selectors;
