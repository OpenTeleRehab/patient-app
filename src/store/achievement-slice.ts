import { createSlice } from '@reduxjs/toolkit';

import { accountSwitched } from '@/store/account-slice';
import { achievementApi } from '@/store/api/achievement-api';
import type { Achievement } from '@/types/achievement';

// Persisted copy of the patient's badges, so the Achievements screen opens offline
type AchievementState = {
  achievements: Achievement[];
};

const initialState: AchievementState = {
  achievements: [],
};

export const achievementSlice = createSlice({
  name: 'achievement',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder.addCase(accountSwitched, () => initialState);
    builder.addMatcher(achievementApi.endpoints.getAchievements.matchFulfilled, (state, { payload }) => {
      state.achievements = payload;
    });
  },
  selectors: {
    selectAchievements: (state) => state.achievements,
  },
});

export const { selectAchievements } = achievementSlice.selectors;
