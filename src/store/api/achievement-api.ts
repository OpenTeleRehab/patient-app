import { api } from '@/store/api';
import type { ApiResponse } from '@/store/api/base-query';
import type { Achievement } from '@/types/achievement';

export const achievementApi = api.injectEndpoints({
  endpoints: (build) => ({
    // Refetched after completing activities (`Achievement` tag)
    getAchievements: build.query<Achievement[], void>({
      query: () => '/achievement/get-patient-achievements',
      transformResponse: (response: ApiResponse<Achievement[]>) => response.data,
      providesTags: ['Achievement'],
    }),
  }),
});

export const { useGetAchievementsQuery } = achievementApi;
