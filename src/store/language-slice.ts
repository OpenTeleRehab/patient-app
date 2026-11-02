import { createSlice } from '@reduxjs/toolkit';

import { languageApi } from '@/store/api/language-api';
import type { Language } from '@/types/language';

// Persisted: profile screens, text-to-speech and surveys look up the user's language offline
type LanguageState = {
  languages: Language[];
};

const initialState: LanguageState = {
  languages: [],
};

export const languageSlice = createSlice({
  name: 'language',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder.addMatcher(languageApi.endpoints.getLanguages.matchFulfilled, (state, { payload }) => {
      state.languages = payload;
    });
  },
  selectors: {
    selectLanguages: (state) => state.languages,
  },
});

export const { selectLanguages } = languageSlice.selectors;
