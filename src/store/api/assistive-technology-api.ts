import { api } from '@/store/api';
import type { ApiResponse } from '@/store/api/base-query';
import type { AssistiveTechnology } from '@/types/assistive-technology';

export const assistiveTechnologyApi = api.injectEndpoints({
  endpoints: (build) => ({
    // Translated into a backend language id (`languageId` of the `translation` slice)
    getAssistiveTechnologies: build.query<AssistiveTechnology[], number>({
      query: (languageId) => ({ url: '/assistive-technologies', params: { lang: languageId }, target: 'admin' }),
      transformResponse: (response: ApiResponse<AssistiveTechnology[]>) => response.data,
      providesTags: ['AssistiveTechnology'],
      // Read from the assistive technology slice, which only `matchFulfilled` updates: a cached response for a
      // language switched back to would be reused without a request, leaving the names in the other language
      keepUnusedDataFor: 0,
    }),
  }),
});

export const { useGetAssistiveTechnologiesQuery } = assistiveTechnologyApi;
