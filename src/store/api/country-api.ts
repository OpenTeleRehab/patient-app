import { api } from '@/store/api';
import type { ApiResponse } from '@/store/api/base-query';
import type { Country } from '@/types/country';

export const countryApi = api.injectEndpoints({
  endpoints: (build) => ({
    getCountries: build.query<Country[], void>({
      query: () => ({ url: '/country', target: 'admin' }),
      transformResponse: (response: ApiResponse<Country[]>) => response.data,
      providesTags: ['Country'],
    }),
    // Countries offered when health workers create patients
    getDefinedCountries: build.query<Country[], void>({
      query: () => ({ url: '/country/list/defined-country', target: 'globalAdmin' }),
      transformResponse: (response: ApiResponse<Country[]>) => response.data,
      providesTags: ['Country'],
    }),
    getCountryByClinic: build.query<Country | null, { clinic_id: number; service_type?: string }>({
      query: (params) => ({ url: '/country/list/by-clinic', params }),
      transformResponse: (response: ApiResponse<Country | null>) => response.data,
    }),
  }),
});

export const { useGetCountriesQuery, useGetDefinedCountriesQuery } = countryApi;
