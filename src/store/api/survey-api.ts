import { api } from '@/store/api';
import type { ApiResponse } from '@/store/api/base-query';
import type { PublishedSurveysArgs, Survey, SurveySkip, SurveySubmission } from '@/types/survey';

const surveyApi = api.injectEndpoints({
  endpoints: (build) => ({
    getPublishedSurveys: build.query<Survey[], PublishedSurveysArgs>({
      query: (params) => ({ url: '/survey/list/publish-survey', params }),
      transformResponse: (response: ApiResponse<Survey[] | null>) => response.data ?? [],
      providesTags: ['Survey'],
    }),
    // Neither mutation invalidates the list: a skipped survey is still listed (it has no answer), so the survey
    // modal drops the current survey itself
    submitSurvey: build.mutation<void, SurveySubmission>({
      query: (body) => ({ url: '/survey/submit', method: 'POST', body }),
      transformResponse: () => undefined,
      extraOptions: { showLoading: true },
    }),
    skipSurvey: build.mutation<void, SurveySkip>({
      query: (body) => ({ url: '/survey/skip', method: 'POST', body }),
      transformResponse: () => undefined,
    }),
  }),
});

export const { useGetPublishedSurveysQuery, useSubmitSurveyMutation, useSkipSurveyMutation } = surveyApi;
