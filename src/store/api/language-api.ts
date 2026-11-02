import { api } from '@/store/api';
import type { ApiResponse } from '@/store/api/base-query';
import type { Language } from '@/types/language';

export const languageApi = api.injectEndpoints({
  endpoints: (build) => ({
    getLanguages: build.query<Language[], void>({
      query: () => ({ url: '/language', target: 'globalAdmin' }),
      transformResponse: (response: ApiResponse<Language[]>) => response.data,
      providesTags: ['Language'],
    }),
  }),
});

export const { useGetLanguagesQuery } = languageApi;
