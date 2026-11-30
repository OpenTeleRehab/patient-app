import { Image } from 'expo-image';

import { api } from '@/store/api';
import type { ApiResponse } from '@/store/api/base-query';
import type {
  Interview,
  InterviewSubmission,
  QuestionnaireFile,
  ScreeningQuestionnaire,
} from '@/types/screening-questionnaire';

// Images of questions and options are served by the global admin API; render them with the same URL
// (and the default `disk` cache policy) so the prefetched copies are used offline.
export const getQuestionnaireFileUrl = (file: QuestionnaireFile) =>
  `${process.env.EXPO_PUBLIC_ADMIN_API_BASE_URL}/file/${file.id}`;

const prefetchImages = (questionnaires: ScreeningQuestionnaire[]) => {
  const urls = questionnaires
    .flatMap((questionnaire) => questionnaire.sections)
    .flatMap((section) => section.questions)
    .flatMap((question) => [question.file, ...(question.options ?? []).map((option) => option.file)])
    .filter((file): file is QuestionnaireFile => !!file?.id)
    .map(getQuestionnaireFileUrl);

  if (urls.length) {
    // Best effort: a missing image only shows as a blank offline
    Image.prefetch(urls, 'disk').catch(() => {});
  }
};

export const interviewHistoryKey = (userId: number | string, questionnaireId: number) => `${userId}_${questionnaireId}`;

export const screeningQuestionnaireApi = api.injectEndpoints({
  endpoints: (build) => ({
    getScreeningQuestionnaires: build.query<ScreeningQuestionnaire[], void>({
      query: () => '/screening-questionnaires-list',
      transformResponse: (response: ApiResponse<ScreeningQuestionnaire[]>) => response.data,
      providesTags: ['ScreeningQuestionnaire'],
      // Interviews can be taken offline, so download their images up front
      onQueryStarted: async (_arg, { queryFulfilled }) => {
        try {
          const { data } = await queryFulfilled;

          prefetchImages(data);
        } catch {
          // The failure is handled by whoever started the query
        }
      },
    }),
    getInterviewHistory: build.query<Interview[], { userId: number; questionnaireId: number }>({
      query: ({ userId, questionnaireId }) => ({
        url: '/screening-questionnaires-history-list',
        params: { user_id: userId, questionnaire_id: questionnaireId },
      }),
      transformResponse: (response: ApiResponse<Interview[]>) => response.data,
      providesTags: (_result, _error, { userId, questionnaireId }) => [
        { type: 'InterviewHistory', id: interviewHistoryKey(userId, questionnaireId) },
      ],
    }),
    // No overlay or error toast: also used by the offline sync (screens track the submit themselves)
    submitInterview: build.mutation<Interview, InterviewSubmission>({
      query: ({ questionnaireId, userId, answers }) => {
        const body = new FormData();

        body.append('user_id', String(userId));
        body.append('answers', JSON.stringify(answers));

        return { url: `/screening-questionnaires/${questionnaireId}/submit`, method: 'POST', body };
      },
      transformResponse: (response: ApiResponse<Interview>) => response.data,
      invalidatesTags: (_result, _error, { userId, questionnaireId }) => [
        { type: 'InterviewHistory', id: interviewHistoryKey(userId, questionnaireId) },
      ],
    }),
  }),
});

export const { useGetScreeningQuestionnairesQuery, useGetInterviewHistoryQuery, useSubmitInterviewMutation } =
  screeningQuestionnaireApi;
