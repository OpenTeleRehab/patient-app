import { createSlice } from '@reduxjs/toolkit';

type LoadingState = {
  // Operations currently showing the global loading overlay; a count, so overlapping ones don't hide it early
  pending: number;
};

const initialState: LoadingState = {
  pending: 0,
};

export const loadingSlice = createSlice({
  name: 'loading',
  initialState,
  reducers: {
    loadingStarted(state) {
      state.pending += 1;
    },
    loadingFinished(state) {
      state.pending = Math.max(0, state.pending - 1);
    },
  },
  selectors: {
    selectIsGlobalLoading: (state) => state.pending > 0,
  },
});

export const { loadingStarted, loadingFinished } = loadingSlice.actions;
export const { selectIsGlobalLoading } = loadingSlice.selectors;
