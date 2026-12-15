import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

import { accountDeleted } from '@/store/account-slice';
import { userApi } from '@/store/api/user-api';
import type { Profile } from '@/types/user';

// The signed-in user's profile; persisted (no secrets: the access token lives in `session`, the PIN and password
// in secure storage), so it's available offline and for offline login. Kept on logout for the PIN login screen.
type UserState = {
  profile: Profile | null;
};

const initialState: UserState = {
  profile: null,
};

export const userSlice = createSlice({
  name: 'user',
  initialState,
  reducers: {
    profileChanged(state, action: PayloadAction<Profile | null>) {
      state.profile = action.payload;
    },
    profilePatched(state, action: PayloadAction<Partial<Profile>>) {
      if (state.profile) {
        Object.assign(state.profile, action.payload);
      }
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(accountDeleted, () => initialState)
      .addMatcher(userApi.endpoints.getHealthWorkerProfile.matchFulfilled, (state, { payload }) => {
        state.profile = payload;
      })
      .addMatcher(userApi.endpoints.getPatientProfile.matchFulfilled, (state, { payload }) => {
        // By identity (ids repeat across countries): a request still running when another account signed in answers
        // for the previous one
        if (state.profile?.identity === payload.identity) {
          state.profile = payload;
        }
      })
      .addMatcher(userApi.endpoints.enableKidTheme.matchFulfilled, (state, { payload }) => {
        state.profile = payload.profile;
      })
      .addMatcher(userApi.endpoints.updatePatientProfile.matchFulfilled, (state, action) => {
        const { id: _id, ...changes } = action.meta.arg.originalArgs;

        if (state.profile) {
          Object.assign(state.profile, changes);
        }
      })
      .addMatcher(userApi.endpoints.updateHealthWorkerProfile.matchFulfilled, (state, action) => {
        if (state.profile) {
          Object.assign(state.profile, action.meta.arg.originalArgs);
        }
      });
  },
  selectors: {
    selectProfile: (state) => state.profile,
  },
});

export const { profileChanged, profilePatched } = userSlice.actions;
export const { selectProfile } = userSlice.selectors;
