import { api } from '@/store/api';
import type { ApiResponse } from '@/store/api/base-query';
import type { Clinic } from '@/types/clinic';

export const clinicApi = api.injectEndpoints({
  endpoints: (build) => ({
    getClinic: build.query<Clinic, number>({
      query: (id) => ({ url: `/clinic/get-by-id/${id}`, target: 'globalAdmin' }),
      transformResponse: (response: ApiResponse<Clinic>) => response.data,
      providesTags: (_result, _error, id) => [{ type: 'Clinic', id }],
    }),
    getClinics: build.query<Clinic[], number>({
      query: (countryId) => ({ url: '/clinics-by-user-country', params: { country_id: countryId } }),
      transformResponse: (response: ApiResponse<Clinic[]>) => response.data,
      providesTags: [{ type: 'Clinic', id: 'LIST' }],
    }),
  }),
});

export const { useGetClinicQuery, useGetClinicsQuery } = clinicApi;
