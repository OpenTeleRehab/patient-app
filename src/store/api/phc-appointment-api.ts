import { api } from '@/store/api';
import type { ApiResponse } from '@/store/api/base-query';
import { formatUtcDate, formatUtcDateTime } from '@/store/api/date-params';
import type {
  PatientAppointment,
  PatientAppointmentPayload,
  PhcAppointmentFilters,
  PhcAppointmentList,
  WorkerAppointment,
  WorkerAppointmentPayload,
} from '@/types/phc-appointment';

// Health worker endpoints only, so they go to the therapist API directly. `/appointment` is the patient
// appointments (forwarded to the patient service), `/appointments` the ones between therapists and health workers.

// No filter: today's and upcoming appointments, with `now` taken when the request is sent
const listParams = (filters: PhcAppointmentFilters | void) =>
  filters && Object.keys(filters).length > 0 ? filters : { date: formatUtcDate(), now: formatUtcDateTime() };

type Id = { id: number };

export const phcAppointmentApi = api.injectEndpoints({
  endpoints: (build) => ({
    getPatientAppointments: build.query<PhcAppointmentList<PatientAppointment>, PhcAppointmentFilters | void>({
      query: (filters) => ({ url: '/appointment', params: listParams(filters), target: 'therapist' }),
      transformResponse: (response: ApiResponse<PhcAppointmentList<PatientAppointment>>) => response.data,
      providesTags: ['PhcAppointment'],
    }),
    createPatientAppointment: build.mutation<void, PatientAppointmentPayload>({
      query: (body) => ({ url: '/appointment', method: 'POST', body, target: 'therapist' }),
      transformResponse: () => undefined,
      extraOptions: { showLoading: true },
      invalidatesTags: ['PhcAppointment'],
    }),
    updatePatientAppointment: build.mutation<void, Id & PatientAppointmentPayload>({
      query: ({ id, ...body }) => ({ url: `/appointment/${id}`, method: 'PUT', body, target: 'therapist' }),
      transformResponse: () => undefined,
      extraOptions: { showLoading: true },
      invalidatesTags: ['PhcAppointment'],
    }),
    updatePatientAppointmentStatus: build.mutation<void, Id & { therapist_status: 'accepted' | 'rejected' }>({
      query: ({ id, ...body }) => ({
        url: `/appointment/updateStatus/${id}`,
        method: 'POST',
        body,
        target: 'therapist',
      }),
      transformResponse: () => undefined,
      extraOptions: { showLoading: true },
      invalidatesTags: ['PhcAppointment'],
    }),
    deletePatientAppointment: build.mutation<void, number>({
      query: (id) => ({ url: `/appointment/${id}`, method: 'DELETE', target: 'therapist' }),
      transformResponse: () => undefined,
      extraOptions: { showLoading: true },
      invalidatesTags: ['PhcAppointment'],
    }),
    // Not invalidating: the list would come back without the unread ones and nothing else would change
    markPatientAppointmentsRead: build.mutation<void, number[]>({
      query: (ids) => ({ url: '/appointment/update-as-read', method: 'PUT', body: ids, target: 'therapist' }),
      transformResponse: () => undefined,
    }),

    getWorkerAppointments: build.query<PhcAppointmentList<WorkerAppointment>, PhcAppointmentFilters | void>({
      query: (filters) => ({ url: '/appointments', params: listParams(filters), target: 'therapist' }),
      transformResponse: (response: ApiResponse<PhcAppointmentList<WorkerAppointment>>) => response.data,
      providesTags: ['PhcAppointment'],
    }),
    createWorkerAppointment: build.mutation<void, WorkerAppointmentPayload>({
      query: (body) => ({ url: '/appointments', method: 'POST', body, target: 'therapist' }),
      transformResponse: () => undefined,
      extraOptions: { showLoading: true },
      invalidatesTags: ['PhcAppointment'],
    }),
    updateWorkerAppointment: build.mutation<void, Id & WorkerAppointmentPayload>({
      query: ({ id, ...body }) => ({ url: `/appointments/${id}`, method: 'PUT', body, target: 'therapist' }),
      transformResponse: () => undefined,
      extraOptions: { showLoading: true },
      invalidatesTags: ['PhcAppointment'],
    }),
    deleteWorkerAppointment: build.mutation<void, number>({
      query: (id) => ({ url: `/appointments/${id}`, method: 'DELETE', target: 'therapist' }),
      transformResponse: () => undefined,
      extraOptions: { showLoading: true },
      invalidatesTags: ['PhcAppointment'],
    }),
    acceptWorkerAppointment: build.mutation<void, number>({
      query: (id) => ({ url: `/appointments/${id}/accept`, method: 'POST', target: 'therapist' }),
      transformResponse: () => undefined,
      extraOptions: { showLoading: true },
      invalidatesTags: ['PhcAppointment'],
    }),
    declineWorkerAppointment: build.mutation<void, number>({
      query: (id) => ({ url: `/appointments/${id}/decline`, method: 'POST', target: 'therapist' }),
      transformResponse: () => undefined,
      extraOptions: { showLoading: true },
      invalidatesTags: ['PhcAppointment'],
    }),
    markWorkerAppointmentsRead: build.mutation<void, number[]>({
      query: (ids) => ({ url: '/appointments/bulk/mark-as-read', method: 'PUT', body: ids, target: 'therapist' }),
      transformResponse: () => undefined,
    }),
  }),
});

export const {
  useGetPatientAppointmentsQuery,
  useCreatePatientAppointmentMutation,
  useUpdatePatientAppointmentMutation,
  useUpdatePatientAppointmentStatusMutation,
  useDeletePatientAppointmentMutation,
  useMarkPatientAppointmentsReadMutation,
  useGetWorkerAppointmentsQuery,
  useCreateWorkerAppointmentMutation,
  useUpdateWorkerAppointmentMutation,
  useDeleteWorkerAppointmentMutation,
  useAcceptWorkerAppointmentMutation,
  useDeclineWorkerAppointmentMutation,
  useMarkWorkerAppointmentsReadMutation,
} = phcAppointmentApi;
