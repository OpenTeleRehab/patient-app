import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

import { accountSwitched } from '@/store/account-slice';
import { appointmentApi } from '@/store/api/appointment-api';
import type { Appointment, PushedAppointment } from '@/types/appointment';
import { isAcceptedByBoth } from '@/utils/appointment-reminders';

// Persisted copy of the first page of the patient's upcoming appointments, so Home can show the next one offline.
// It may be stale: filter out the ones already over or rejected when showing it.
type AppointmentState = {
  upcomingAppointments: Appointment[];
  // Start of the last appointment the server put on that page when it has more after it, null when the page holds them
  // all. Pushes add to the list, so its length no longer says that. Not set in a list saved by an earlier build.
  upcomingPageEnd?: string | null;
};

const initialState: AppointmentState = {
  upcomingAppointments: [],
};

export const appointmentSlice = createSlice({
  name: 'appointment',
  initialState,
  reducers: {
    // An appointment push, maybe with the app closed and no session to reload the list: the saved copy follows it, so
    // the reminders (built from this list) follow it too, also when the app is next opened offline. Replaced by the
    // next list load.
    appointmentPushed: (state, { payload }: PayloadAction<PushedAppointment>) => {
      const saved = state.upcomingAppointments.find((appointment) => appointment.id === payload.id);

      if (saved) {
        Object.assign(saved, payload);
      } else if (isAcceptedByBoth(payload)) {
        // Not on the saved page (e.g. saved before it was requested): added only when it needs a reminder
        state.upcomingAppointments.push({ ...payload, created_at: '' });
      } else {
        return;
      }

      // Also after an update, which may have moved the start: Home shows the first one as the next appointment.
      // UTC `YYYY-MM-DD HH:mm:ss` sorts as text.
      state.upcomingAppointments.sort((a, b) => a.start_date.localeCompare(b.start_date));
    },
  },
  extraReducers: (builder) => {
    builder.addCase(accountSwitched, () => initialState);
    builder.addMatcher(appointmentApi.endpoints.getAppointments.matchFulfilled, (state, action) => {
      if ((action.meta.arg.originalArgs?.page ?? 1) === 1) {
        const { appointments, info } = action.payload;

        state.upcomingAppointments = appointments;
        // UTC `YYYY-MM-DD HH:mm:ss` sorts as text
        state.upcomingPageEnd =
          info.last_page > info.current_page && appointments.length > 0
            ? appointments.map(({ start_date }) => start_date).reduce((last, start) => (start > last ? start : last))
            : null;
      }
    });
  },
  selectors: {
    selectUpcomingAppointments: (state) => state.upcomingAppointments,
    selectUpcomingPageEnd: (state) => state.upcomingPageEnd,
  },
});

export const { appointmentPushed } = appointmentSlice.actions;

export const { selectUpcomingAppointments, selectUpcomingPageEnd } = appointmentSlice.selectors;
