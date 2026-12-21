import type { AppDispatch, RootState } from '@/store';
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
      // The screen shows a failure (`useAppointmentActions`), translating a refusal's key
      extraOptions: { showLoading: true },
      onQueryStarted: async (_args, { dispatch, queryFulfilled }) => {
        // Reloaded either way: a refusal (e.g. `error_message.appointment_started`) means the list is out of date
        await queryFulfilled.catch(() => undefined);
        reloadAppointments(dispatch);
      },
    }),
    deleteAppointment: build.mutation<void, number>({
      query: (id) => ({ url: `/appointment/${id}`, method: 'DELETE' }),
      transformResponse: () => undefined,
      // The screen shows a failure (`useAppointmentActions`), translating a refusal's key
      extraOptions: { showLoading: true },
      onQueryStarted: async (_args, { dispatch, queryFulfilled }) => {
        // Reloaded either way: a refusal (e.g. `error_message.appointment_started`) means the list is out of date
        await queryFulfilled.catch(() => undefined);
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

// At most this many pages are asked for (with 10 a page): only upcoming appointments are listed
const MAX_FIND_PAGES = 50;

// For one opened from a notification that isn't in the loaded list: there's no endpoint for a single appointment, so
// the list is loaded again and then its next pages, until it's there. Each next page follows the list as it is then: a
// reload meanwhile (a push, a return to the app) starts it again from page 1, and a page after it would be ignored.
export const findAppointment = (id: number) => async (dispatch: AppDispatch, getState: () => RootState) => {
  await refreshAppointmentList(dispatch);

  for (let step = 0; step < MAX_FIND_PAGES; step += 1) {
    await dispatch(appointmentApi.util.getRunningQueryThunk('getAppointments', undefined));
    const loaded = appointmentApi.endpoints.getAppointments.select(undefined)(getState()).data;

    if (!loaded || loaded.appointments.some((appointment) => appointment.id === id)) {
      return;
    }

    const { current_page, last_page } = loaded.info;

    if (current_page >= last_page) {
      return;
    }

    const { isError } = await dispatch(
      appointmentApi.endpoints.getAppointments.initiate(
        { page: current_page + 1 },
        { subscribe: false, forceRefetch: true },
      ),
    );

    if (isError) {
      return;
    }
  }
};

export const {
  useGetAppointmentsQuery,
  useRequestAppointmentMutation,
  useUpdateAppointmentStatusMutation,
  useDeleteAppointmentMutation,
} = appointmentApi;
