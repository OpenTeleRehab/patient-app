import { api } from '@/store/api';
import type { ApiResponse } from '@/store/api/base-query';
import type { Profession } from '@/types/profession';

export const professionApi = api.injectEndpoints({
  endpoints: (build) => ({
    getProfessions: build.query<Profession[], number>({
      query: (countryId) => ({ url: '/profession', params: { country_id: countryId } }),
      transformResponse: (response: ApiResponse<Profession[]>) => response.data,
      providesTags: ['Profession'],
    }),
  }),
});

export const { useGetProfessionsQuery } = professionApi;
