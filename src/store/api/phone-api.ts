import { api } from '@/store/api';
import type { ApiResponse } from '@/store/api/base-query';
import type { PhoneLookup } from '@/types/phone';

export const phoneApi = api.injectEndpoints({
  endpoints: (build) => ({
    // Registration shows its own loading and "no account for this number" message
    lookupPhone: build.mutation<PhoneLookup, { phone: string }>({
      query: (params) => ({ url: '/get-phone', params, target: 'phone' }),
      transformResponse: (response: ApiResponse<PhoneLookup>) => response.data,
    }),
  }),
});
