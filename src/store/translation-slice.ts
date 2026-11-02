import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

import { translationApi } from '@/store/api/translation-api';

const DEFAULT_LANGUAGE_ID = 1;

type TranslationState = {
  languageId: number;
  // Persisted so the app is translated offline and on a cold start
  messages: Record<string, string>;
};

const initialState: TranslationState = {
  languageId: DEFAULT_LANGUAGE_ID,
  messages: {},
};

export const translationSlice = createSlice({
  name: 'translation',
  initialState,
  reducers: {
    languageChanged(state, action: PayloadAction<number>) {
      state.languageId = action.payload;
    },
    // Messages already in the API cache for the selected language. Switching back to a language fetched
    // shortly before reuses the cached response without a request, so `matchFulfilled` below doesn't fire.
    cachedMessagesApplied(state, action: PayloadAction<{ languageId: number; messages: Record<string, string> }>) {
      if (action.payload.languageId === state.languageId) {
        state.messages = action.payload.messages;
      }
    },
  },
  extraReducers: (builder) => {
    builder.addMatcher(translationApi.endpoints.getTranslations.matchFulfilled, (state, action) => {
      // Ignore a late response for a language the user has already switched away from
      if (action.meta.arg.originalArgs === state.languageId) {
        state.messages = action.payload;
      }
    });
  },
  selectors: {
    selectLanguageId: (state) => state.languageId,
    selectMessages: (state) => state.messages,
  },
});

export const { languageChanged, cachedMessagesApplied } = translationSlice.actions;
export const { selectLanguageId, selectMessages } = translationSlice.selectors;
