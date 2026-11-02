import type { AppDispatch } from '@/store';
import { api } from '@/store/api';
import type { ApiResponse } from '@/store/api/base-query';
import { formatUtcDateTime } from '@/store/api/date-params';
import type { Appointment, AppointmentPages, AppointmentRequest, AppointmentStatus } from '@/types/appointment';

// One size for every caller: pages are offset-based, so mixing sizes makes appended pages overlap
export const APPOINTMENT_PAGE_SIZE = 10;

// Pass the next page as `data.info.current_page + 1` to load more
type AppointmentListArgs = { page?: number };

const pageOf = (args: AppointmentListArgs | undefined) => args?.page ?? 1;

export const appointmentApi = api.injectEndpoints({
  endpoints: (build) => ({
    // One cache entry for all pages: page 1 replaces the list, the next page is appended. Only one request per entry
    // runs at a time, so responses can't arrive out of order.
    getAppointments: build.query<AppointmentPages, AppointmentListArgs | void>({
      query: (args) => ({
        url: '/appointment/get-patient-appointments',
        // `now` is taken when the request is sent, so it doesn't split the cache
        params: { page_size: APPOINTMENT_PAGE_SIZE, page: pageOf(args ?? undefined), now: formatUtcDateTime() },
      }),
      transformResponse: (response: ApiResponse<Appointment[]>, _meta, args) => ({
        appointments: response.data,
        info: response.info ?? { current_page: pageOf(args ?? undefined), last_page: 1, total_count: 0 },
      }),
      serializeQueryArgs: ({ endpointName }) => endpointName,
      merge: (current, incoming, { arg }) => {
        const page = pageOf(arg ?? undefined);
        const loadedPage = current.info.current_page;

        if (page === 1) {
          return incoming;
        }

        if (page <= loadedPage + 1) {
          // The next page, or a refetch (focus, reconnect) of one already loaded: it replaces that page and the ones
          // after it, which load again on scroll
          return {
            appointments: [
              ...current.appointments.slice(0, (page - 1) * APPOINTMENT_PAGE_SIZE),
              ...incoming.appointments,
            ],
            info: incoming.info,
          };
        }

        // A page past the next one (the list was reloaded meanwhile): ignore it rather than leave a gap
        return current;
      },
      forceRefetch: ({ currentArg, previousArg }) =>
        pageOf(currentArg ?? undefined) !== pageOf(previousArg ?? undefined),
    }),
    // A refusal (e.g. `error_message.appointment_overlap`) comes back as an `ApiError` whose `message` is a
    // translation key
    requestAppointment: build.mutation<void, AppointmentRequest>({
      query: (body) => ({ url: '/appointment/request-appointment', method: 'POST', body }),
      transformResponse: () => undefined,
      extraOptions: { showLoading: true },
      onQueryStarted: async (_args, { dispatch, queryFulfilled }) => {
        // Reloaded either way: a refusal may mean the list changed meanwhile
        await queryFulfilled.catch(() => undefined);
        reloadAppointments(dispatch);
      },
    }),
    updateAppointmentStatus: build.mutation<void, { id: number; status: AppointmentStatus }>({
      query: ({ id, status }) => ({
        url: `/appointment/update-patient-status/${id}`,
        method: 'POST',
        body: { status },
      }),
      transformResponse: () => undefined,
      extraOptions: { showLoading: true, showError: true },
      onQueryStarted: async (_args, { dispatch, queryFulfilled }) => {
        await queryFulfilled;
        reloadAppointments(dispatch);
      },
    }),
    deleteAppointment: build.mutation<void, number>({
      query: (id) => ({ url: `/appointment/${id}`, method: 'DELETE' }),
      transformResponse: () => undefined,
      extraOptions: { showLoading: true, showError: true },
      onQueryStarted: async (_args, { dispatch, queryFulfilled }) => {
        await queryFulfilled;
        reloadAppointments(dispatch);
      },
    }),
  }),
});

// Reload from page 1 whether or not a screen shows the list, so the persisted copy is updated too: a tag refetch
// would only reload the last page loaded. A load already running is waited for first, as a forced fetch would
// otherwise be skipped while it runs.
export const reloadAppointments = async (dispatch: AppDispatch) => {
  await dispatch(appointmentApi.util.getRunningQueryThunk('getAppointments', { page: 1 }));
  dispatch(appointmentApi.endpoints.getAppointments.initiate({ page: 1 }, { subscribe: false, forceRefetch: true }));
};

// Like `reloadAppointments`, but a load already running is recent enough: for start, reconnect and resume, so Home
// loading the list at the same time doesn't make it load twice
export const refreshAppointmentList = async (dispatch: AppDispatch) => {
  const running = dispatch(appointmentApi.util.getRunningQueryThunk('getAppointments', { page: 1 }));

  if (running) {
    await running;
    return;
  }

  await dispatch(
    appointmentApi.endpoints.getAppointments.initiate({ page: 1 }, { subscribe: false, forceRefetch: true }),
  );
};

export const {
  useGetAppointmentsQuery,
  useRequestAppointmentMutation,
  useUpdateAppointmentStatusMutation,
  useDeleteAppointmentMutation,
} = appointmentApi;
