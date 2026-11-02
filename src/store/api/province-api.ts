import { api } from '@/store/api';
import type { ApiResponse } from '@/store/api/base-query';
import type { Province } from '@/types/province';

export const provinceApi = api.injectEndpoints({
  endpoints: (build) => ({
    // Provinces the health worker may see
    getProvinces: build.query<Province[], void>({
      query: () => '/provinces',
      transformResponse: (response: ApiResponse<Province[]>) => response.data,
      providesTags: ['Province'],
    }),
    getProvincesByUserCountry: build.query<Province[], void>({
      query: () => '/provinces-by-user-country',
      transformResponse: (response: ApiResponse<Province[]>) => response.data,
      providesTags: ['Province'],
    }),
  }),
});

export const { useGetProvincesQuery, useGetProvincesByUserCountryQuery } = provinceApi;
