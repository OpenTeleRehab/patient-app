import { api } from '@/store/api';
import type { ApiResponse, ApiTarget } from '@/store/api/base-query';
import type { StaticPage } from '@/types/static-page';

// `null` when the page doesn't exist (the backend sends an empty array)
const transformResponse = (response: ApiResponse<StaticPage | []>) =>
  Array.isArray(response.data) ? null : response.data;

const staticPageQuery = (urlSegment: string, languageId: number, target: ApiTarget) => ({
  url: '/page/static-page-data',
  params: { 'url-segment': urlSegment, platform: 'patient_app', lang: languageId },
  target,
});

export const staticPageApi = api.injectEndpoints({
  endpoints: (build) => ({
    // About us comes from the user's organisation admin API, FAQ from the global one
    getAboutPage: build.query<StaticPage | null, number>({
      query: (languageId) => staticPageQuery('about-us', languageId, 'admin'),
      transformResponse,
      providesTags: ['StaticPage'],
    }),
    getFaqPage: build.query<StaticPage | null, number>({
      query: (languageId) => staticPageQuery('faq', languageId, 'globalAdmin'),
      transformResponse,
      providesTags: ['StaticPage'],
    }),
  }),
});

export const { useGetAboutPageQuery, useGetFaqPageQuery } = staticPageApi;
