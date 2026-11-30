import { api } from '@/store/api';
import type { ApiResponse } from '@/store/api/base-query';
import type { PhcWorker, Therapist } from '@/types/therapist';

export const therapistApi = api.injectEndpoints({
  endpoints: (build) => ({
    getTherapistsByIds: build.query<Therapist[], number[]>({
      query: (ids) => ({ url: '/therapist/by-ids', params: { ids: JSON.stringify(ids) } }),
      transformResponse: (response: ApiResponse<Therapist[]>) => response.data,
      providesTags: ['Therapist'],
    }),
    getPhcWorkersByIds: build.query<PhcWorker[], number[]>({
      query: (ids) => ({ url: '/phc-worker/by-ids', params: { ids: JSON.stringify(ids) } }),
      transformResponse: (response: ApiResponse<PhcWorker[]>) => response.data,
      providesTags: ['PhcWorker'],
    }),
    getPhcWorkers: build.query<PhcWorker[], void>({
      query: () => '/phc-workers',
      transformResponse: (response: ApiResponse<PhcWorker[]>) => response.data,
      providesTags: ['PhcWorker'],
    }),
    getReferralTherapists: build.query<Therapist[], void>({
      query: () => '/phc-workers/get-referral-therapists',
      transformResponse: (response: ApiResponse<Therapist[]>) => response.data,
      providesTags: ['Therapist'],
    }),
  }),
});

export const { useGetTherapistsByIdsQuery, useGetPhcWorkersByIdsQuery, useGetReferralTherapistsQuery } = therapistApi;
