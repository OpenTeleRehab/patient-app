import { api } from '@/store/api';
import type { ApiResponse } from '@/store/api/base-query';

type TranslationMessage = {
  key: string;
  value: string;
};

export const translationApi = api.injectEndpoints({
  endpoints: (build) => ({
    getTranslations: build.query<Record<string, string>, number>({
      query: (languageId) => ({
        url: '/translation/i18n/patient_app',
        params: { lang: languageId },
        target: 'globalAdmin',
      }),
      transformResponse: (response: ApiResponse<TranslationMessage[]>) =>
        Object.fromEntries(response.data.map((message) => [message.key, message.value])),
    }),
  }),
});

export const { useGetTranslationsQuery } = translationApi;
