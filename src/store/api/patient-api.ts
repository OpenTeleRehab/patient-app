import type { RootState } from '@/store';
import { api } from '@/store/api';
import type { ApiResponse } from '@/store/api/base-query';
import { selectPhcServiceIdentity } from '@/store/phc-service-slice';
import type { Patient, PatientInput } from '@/types/patient';

// Create, update, the phone check and the pending supplementary removal are also used by the offline sync, so they
// show no loading overlay or error toasts; screens track their submit and show the result themselves.
export const patientApi = api.injectEndpoints({
  endpoints: (build) => ({
    // The arg (the signed-in health worker's id) isn't sent: the `patient` slice needs it to keep this worker's
    // unsynced local copies when merging
    getPhcWorkerPatients: build.query<Patient[], number>({
      query: () => '/patient/list-for-phc-worker',
      transformResponse: (response: ApiResponse<Patient[]>) => response.data,
      providesTags: [{ type: 'Patient', id: 'LIST' }],
    }),
    getPatientsByIds: build.query<Patient[], number[]>({
      // Laravel array params: `patient_ids[]=1&patient_ids[]=2`
      query: (ids) => `/patient/list/by-ids?${ids.map((id) => `patient_ids[]=${id}`).join('&')}`,
      transformResponse: (response: ApiResponse<Patient[]>) => response.data,
      providesTags: (result) => [
        { type: 'Patient', id: 'LIST' },
        ...(result ?? []).map(({ id }) => ({ type: 'Patient' as const, id })),
      ],
    }),
    // Also checks the Vietnam database. `patient_id` excludes the patient being edited.
    checkPatientPhone: build.query<boolean, { phone: string; patient_id?: number | string | null }>({
      query: ({ phone, patient_id }) => ({
        url: '/patient/by-phone-number',
        // A null param would be sent as the string "null"
        params: patient_id ? { phone, patient_id } : { phone },
      }),
      transformResponse: (response: ApiResponse<number>) => !!response.data,
      // Always ask the server: the answer changes as patients are created
      keepUnusedDataFor: 0,
    }),
    createPatient: build.mutation<Patient, PatientInput & { id?: number | string; status?: string; local_id?: string }>(
      {
        queryFn: async ({ id, status, local_id, ...patient }, { getState }, _extraOptions, baseQuery) => {
          // `id`, `status` and `local_id` are local bookkeeping of offline patients; the server sets the id
          const result = await baseQuery({
            url: '/patient',
            method: 'POST',
            body: { ...patient, phc_service_identity: selectPhcServiceIdentity(getState() as RootState) },
          });

          return result.error ? { error: result.error } : { data: (result.data as ApiResponse<Patient>).data };
        },
        // A new patient may come with supplementary health worker invitations (transfers)
        invalidatesTags: [{ type: 'Patient', id: 'LIST' }, 'Transfer'],
      },
    ),
    updatePatient: build.mutation<
      void,
      { id: number | string; patient: PatientInput & { status?: string; local_id?: string } }
    >({
      // The edit form holds the patient's lead therapist_id; the gateway's data access check rejects it (403)
      // as it is not the health worker's own id. `status` and `local_id` are local bookkeeping of offline edits.
      query: ({ id, patient: { therapist_id, status, local_id, ...patient } }) => ({
        url: `/patient/${id}`,
        method: 'PUT',
        body: patient,
      }),
      invalidatesTags: (_result, _error, { id }) => [
        { type: 'Patient', id: 'LIST' },
        { type: 'Patient', id },
        'Transfer',
      ],
    }),
    setPatientEnabled: build.mutation<void, { id: number; enabled: boolean }>({
      query: ({ id, enabled }) => ({
        url: `/patient/activateDeactivateAccount/${id}`,
        method: 'POST',
        body: { enabled },
      }),
      invalidatesTags: (_result, _error, { id }) => [
        { type: 'Patient', id: 'LIST' },
        { type: 'Patient', id },
      ],
      extraOptions: { showLoading: true, showError: true },
    }),
    deletePatient: build.mutation<void, number>({
      query: (id) => ({ url: `/patient/deleteAccount/${id}`, method: 'POST' }),
      invalidatesTags: (_result, _error, id) => [
        { type: 'Patient', id: 'LIST' },
        { type: 'Patient', id },
      ],
      extraOptions: { showLoading: true, showError: true },
    }),
    // Takes the id of the `supplementary` transfer (the invitation)
    deletePendingSupplementary: build.mutation<void, number>({
      query: (transferId) => ({ url: `/transfer/${transferId}`, method: 'DELETE' }),
      invalidatesTags: ['Transfer'],
    }),
  }),
});

export const {
  useGetPhcWorkerPatientsQuery,
  useGetPatientsByIdsQuery,
  useSetPatientEnabledMutation,
  useDeletePatientMutation,
  useDeletePendingSupplementaryMutation,
} = patientApi;
