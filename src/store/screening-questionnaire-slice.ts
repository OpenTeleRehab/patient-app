import { createSlice, original, type PayloadAction } from '@reduxjs/toolkit';

import { interviewHistoryKey, screeningQuestionnaireApi } from '@/store/api/screening-questionnaire-api';
import { OFFLINE_STATUS, type OfflineStatus } from '@/types/patient';
import type { Interview, OfflineInterview, ScreeningQuestionnaire } from '@/types/screening-questionnaire';

// Persisted: health workers take interviews offline, so the questionnaires, the last known histories and the
// queue of interviews waiting to be sent must survive a restart
type ScreeningQuestionnaireState = {
  questionnaires: ScreeningQuestionnaire[];
  // By `interviewHistoryKey(userId, questionnaireId)`
  historyByKey: Record<string, Interview[]>;
  offlineInterviews: OfflineInterview[];
};

const initialState: ScreeningQuestionnaireState = {
  questionnaires: [],
  historyByKey: {},
  offlineInterviews: [],
};

export const screeningQuestionnaireSlice = createSlice({
  name: 'screeningQuestionnaire',
  initialState,
  reducers: {
    interviewQueuedOffline(state, action: PayloadAction<OfflineInterview>) {
      state.offlineInterviews.push(action.payload);
    },
    // The interviews of a patient created offline follow it: new server id once created, or `user-duplicate`
    // (held back) when its phone number was taken
    offlineInterviewsUserChanged(
      state,
      action: PayloadAction<{ fromUserId: number | string; toUserId?: number; status: OfflineStatus }>,
    ) {
      const { fromUserId, toUserId, status } = action.payload;

      state.offlineInterviews.forEach((interview) => {
        if (interview.userId === fromUserId) {
          interview.userId = toUserId ?? interview.userId;
          interview.status = status;
        }
      });
    },
    // Refused by the server for good: kept, marked so the sync stops sending it. Found like `offlineInterviewsSynced`.
    offlineInterviewRejected(state, action: PayloadAction<{ interview: OfflineInterview; syncError?: string }>) {
      const { interview, syncError } = action.payload;
      const index = original(state)!.offlineInterviews.findIndex(
        (item) => item.questionnaire_id === interview.questionnaire_id && item.answers === interview.answers,
      );

      if (index >= 0) {
        state.offlineInterviews[index].status = OFFLINE_STATUS.REJECTED_CREATE;
        state.offlineInterviews[index].sync_error = syncError;
      }
    },
    // Removes only the interviews that were sent, so failed ones and ones queued meanwhile stay. Matched by
    // questionnaire and the very same `answers` array (unchanged by the other reducers)
    offlineInterviewsSynced(state, action: PayloadAction<OfflineInterview[]>) {
      const synced = action.payload;

      state.offlineInterviews = original(state)!.offlineInterviews.filter(
        (interview) =>
          !synced.some(
            (item) => item.questionnaire_id === interview.questionnaire_id && item.answers === interview.answers,
          ),
      );
    },
  },
  extraReducers: (builder) => {
    builder
      .addMatcher(
        screeningQuestionnaireApi.endpoints.getScreeningQuestionnaires.matchFulfilled,
        (state, { payload }) => {
          state.questionnaires = payload;
        },
      )
      .addMatcher(screeningQuestionnaireApi.endpoints.getInterviewHistory.matchFulfilled, (state, action) => {
        const { userId, questionnaireId } = action.meta.arg.originalArgs;

        state.historyByKey[interviewHistoryKey(userId, questionnaireId)] = action.payload;
      })
      // A sent interview is added to the saved history right away (the history reload replaces it), so one sent
      // from the offline queue doesn't vanish from the history list between leaving the queue and the reload
      .addMatcher(screeningQuestionnaireApi.endpoints.submitInterview.matchFulfilled, (state, action) => {
        const { userId, questionnaireId } = action.meta.arg.originalArgs;
        const key = interviewHistoryKey(userId, questionnaireId);
        const history = state.historyByKey[key] ?? [];

        if (action.payload?.id != null && !history.some((item) => item.id === action.payload.id)) {
          state.historyByKey[key] = [...history, action.payload];
        }
      });
  },
  selectors: {
    selectScreeningQuestionnaires: (state) => state.questionnaires,
    selectInterviewHistoryByKey: (state) => state.historyByKey,
    selectOfflineInterviews: (state) => state.offlineInterviews,
  },
});

export const {
  interviewQueuedOffline,
  offlineInterviewRejected,
  offlineInterviewsUserChanged,
  offlineInterviewsSynced,
} = screeningQuestionnaireSlice.actions;
export const { selectScreeningQuestionnaires, selectInterviewHistoryByKey, selectOfflineInterviews } =
  screeningQuestionnaireSlice.selectors;
