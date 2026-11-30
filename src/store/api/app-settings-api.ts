import { api } from '@/store/api';
import type { ApiResponse } from '@/store/api/base-query';

type RequiredAppVersion = {
  // Minimum native build number (Android versionCode / iOS CFBundleVersion)
  buildNumber: number;
  // The setting ends with "f" ("120f") when users can't skip the update
  isForced: boolean;
};

const appSettingsApi = api.injectEndpoints({
  endpoints: (build) => ({
    getRequiredAppVersion: build.query<RequiredAppVersion | null, 'android' | 'ios'>({
      query: (platform) => ({ url: '/app/settings', params: { name: platform } }),
      transformResponse: (response: ApiResponse<string | null>) => {
        const buildNumber = parseInt(response.data ?? '', 10);

        return Number.isNaN(buildNumber) ? null : { buildNumber, isForced: (response.data ?? '').includes('f') };
      },
    }),
  }),
});

export const { useGetRequiredAppVersionQuery } = appSettingsApi;
