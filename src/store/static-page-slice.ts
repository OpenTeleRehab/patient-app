import { createSlice } from '@reduxjs/toolkit';

import { staticPageApi } from '@/store/api/static-page-api';
import { userApi } from '@/store/api/user-api';
import type { StaticPage } from '@/types/static-page';
import type { TermsDocument } from '@/types/user';

// Persisted so the pages open offline. Each holds the last one fetched, in whichever language that was; a missing
// page is stored as null.
type StaticPageState = {
  about: StaticPage | null;
  faq: StaticPage | null;
  termsOfService: TermsDocument | null;
  privacyPolicy: TermsDocument | null;
};

const initialState: StaticPageState = {
  about: null,
  faq: null,
  termsOfService: null,
  privacyPolicy: null,
};

export const staticPageSlice = createSlice({
  name: 'staticPage',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addMatcher(staticPageApi.endpoints.getAboutPage.matchFulfilled, (state, { payload }) => {
        state.about = payload;
      })
      .addMatcher(staticPageApi.endpoints.getFaqPage.matchFulfilled, (state, { payload }) => {
        state.faq = payload;
      })
      .addMatcher(userApi.endpoints.getTermsOfService.matchFulfilled, (state, { payload }) => {
        state.termsOfService = payload;
      })
      .addMatcher(userApi.endpoints.getPrivacyPolicy.matchFulfilled, (state, { payload }) => {
        state.privacyPolicy = payload;
      });
  },
  selectors: {
    selectAboutPage: (state) => state.about,
    selectFaqPage: (state) => state.faq,
    selectTermsOfService: (state) => state.termsOfService,
    selectPrivacyPolicy: (state) => state.privacyPolicy,
  },
});

export const { selectAboutPage, selectFaqPage, selectTermsOfService, selectPrivacyPolicy } = staticPageSlice.selectors;
