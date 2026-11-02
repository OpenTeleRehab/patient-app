import { api } from '@/store/api';
import type { ApiResponse } from '@/store/api/base-query';
import { formatLocalDate } from '@/store/api/date-params';
import type { ActivityCompletion, GoalCompletion, QuestionnaireCompletion, TreatmentPlan } from '@/types/activity';

// The `complete_*` endpoints read `json_decode($request[0])`: the first element of the JSON body must be the list,
// itself JSON-encoded
const completionBody = (items: unknown[]) => [JSON.stringify(items)];

export const activityApi = api.injectEndpoints({
  endpoints: (build) => ({
    // `null` when the patient has no plan running today (the backend sends an empty array)
    getTreatmentPlan: build.query<TreatmentPlan | null, number>({
      query: (languageId) => ({
        url: '/treatment-plan/get-treatment-plan',
        params: { today: formatLocalDate(), lang: languageId },
      }),
      transformResponse: (response: ApiResponse<TreatmentPlan | []>) =>
        Array.isArray(response.data) ? null : response.data,
      providesTags: ['TreatmentPlan'],
      // Screens read the plan from the activity slice, which only `matchFulfilled` updates. A cached response kept
      // for the previous language would be reused on switching back to it, with no request, leaving the plan in
      // the language switched away from.
      keepUnusedDataFor: 0,
    }),
    completeActivities: build.mutation<void, ActivityCompletion[]>({
      query: (items) => ({ url: '/treatment-plan/complete_activity', method: 'POST', body: completionBody(items) }),
      transformResponse: () => undefined,
      // Completing tasks also moves the daily-task streak behind the achievements
      invalidatesTags: ['TreatmentPlan', 'Achievement'],
    }),
    completeQuestionnaires: build.mutation<void, QuestionnaireCompletion[]>({
      query: (items) => ({
        url: '/treatment-plan/complete_questionnaire',
        method: 'POST',
        body: completionBody(items),
      }),
      transformResponse: () => undefined,
      invalidatesTags: ['TreatmentPlan'],
    }),
    completeGoals: build.mutation<void, GoalCompletion[]>({
      query: (items) => ({ url: '/treatment-plan/complete_goal', method: 'POST', body: completionBody(items) }),
      transformResponse: () => undefined,
      invalidatesTags: ['TreatmentPlan'],
    }),
  }),
});

export const { useGetTreatmentPlanQuery } = activityApi;
