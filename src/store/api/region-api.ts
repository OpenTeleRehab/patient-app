import { api } from '@/store/api';
import type { ApiResponse } from '@/store/api/base-query';
import type { Region } from '@/types/region';

export const regionApi = api.injectEndpoints({
  endpoints: (build) => ({
    getRegions: build.query<Region[], void>({
      query: () => '/regions',
      transformResponse: (response: ApiResponse<Region[]>) => response.data,
      providesTags: ['Region'],
    }),
  }),
});

export const { useGetRegionsQuery } = regionApi;
