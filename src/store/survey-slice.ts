import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

import { accountDeleted } from '@/store/account-slice';

// When each survey was last shown (ISO date-time), by profile id and then `surveyKey` (the survey id, or with the plan
// and phase for a start / end survey), for its frequency: on a shared phone, one account being shown a survey
// mustn't hold it back from the next. Persisted.
type SurveyState = {
  lastShownAt: Record<number, Record<string, string>>;
  // The account the previous app's AsyncStorage `lastSurveyShownDate_<id>` keys belong to (the one it was signed in
  // with when updated): `SurveyHost` reads them for that account only
  legacyOwnerId: number | null;
  // Surveys submitted from this device, by profile id (`surveyKey`): never shown again, even if the server
  // still lists one (its list leaves out answered surveys, but a stale or broken one asked again every week)
  answered: Record<number, string[]>;
};

const initialState: SurveyState = {
  lastShownAt: {},
  legacyOwnerId: null,
  answered: {},
};

const NONE_SHOWN: Record<string, string> = {};
const NONE_ANSWERED: string[] = [];

export const surveySlice = createSlice({
  name: 'survey',
  initialState,
  reducers: {
    surveyShown(state, action: PayloadAction<{ userId: number; key: string }>) {
      const { userId, key } = action.payload;

      state.lastShownAt[userId] = { ...state.lastShownAt[userId], [key]: new Date().toISOString() };
    },
    surveyAnswered(state, action: PayloadAction<{ userId: number; key: string }>) {
      const { userId, key } = action.payload;
      const answered = state.answered[userId] ?? [];

      if (!answered.includes(key)) {
        state.answered[userId] = [...answered, key];
      }
    },
  },
  extraReducers: (builder) => {
    builder.addCase(accountDeleted, (state, { payload: userId }) => {
      if (userId == null) {
        return;
      }

      delete state.lastShownAt[userId];
      delete state.answered[userId];

      if (state.legacyOwnerId === userId) {
        state.legacyOwnerId = null;
      }
    });
  },
  selectors: {
    // Constants when there's none, so the selectors' results don't change on every call
    selectSurveysLastShownAt: (state, userId: number) => state.lastShownAt[userId] ?? NONE_SHOWN,
    selectSurveysAnswered: (state, userId: number) => state.answered[userId] ?? NONE_ANSWERED,
    selectSurveyLegacyOwnerId: (state) => state.legacyOwnerId,
  },
});

export const { surveyAnswered, surveyShown } = surveySlice.actions;
export const { selectSurveyLegacyOwnerId, selectSurveysAnswered, selectSurveysLastShownAt } = surveySlice.selectors;
