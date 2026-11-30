import { api } from '@/store/api';
import type { ApiResponse } from '@/store/api/base-query';
import type { PhcService } from '@/types/phc-service';
import type { PhcWorker } from '@/types/therapist';

export const phcServiceApi = api.injectEndpoints({
  endpoints: (build) => ({
    getPhcServices: build.query<PhcService[], void>({
      query: () => '/phc-services',
      transformResponse: (response: ApiResponse<PhcService[]>) => response.data,
      providesTags: ['PhcService'],
    }),
    getPhcService: build.query<PhcService, number>({
      query: (id) => ({ url: '/phc-service/get-by-id', params: { id }, target: 'globalAdmin' }),
      transformResponse: (response: ApiResponse<PhcService>) => response.data,
      providesTags: (_result, _error, id) => [{ type: 'PhcService', id }],
    }),
    getPhcServiceWorkers: build.query<PhcWorker[], { phc_service_id: number }>({
      query: (params) => ({ url: '/phc-workers/list/by-phc-service', params }),
      transformResponse: (response: ApiResponse<PhcWorker[]>) => response.data,
      providesTags: ['PhcWorker'],
    }),
  }),
});

export const { useGetPhcServicesQuery, useGetPhcServiceQuery, useGetPhcServiceWorkersQuery } = phcServiceApi;
