import { createSlice } from '@reduxjs/toolkit';

import { assistiveTechnologyApi } from '@/store/api/assistive-technology-api';
import type { AssistiveTechnology } from '@/types/assistive-technology';

// Persisted: the patient's home screen names their assistive technologies offline
type AssistiveTechnologyState = {
  assistiveTechnologies: AssistiveTechnology[];
};

const initialState: AssistiveTechnologyState = {
  assistiveTechnologies: [],
};

export const assistiveTechnologySlice = createSlice({
  name: 'assistiveTechnology',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder.addMatcher(
      assistiveTechnologyApi.endpoints.getAssistiveTechnologies.matchFulfilled,
      (state, { payload }) => {
        state.assistiveTechnologies = payload;
      },
    );
  },
  selectors: {
    selectAssistiveTechnologies: (state) => state.assistiveTechnologies,
  },
});

export const { selectAssistiveTechnologies } = assistiveTechnologySlice.selectors;
