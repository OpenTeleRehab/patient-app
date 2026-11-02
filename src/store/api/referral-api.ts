import { api } from '@/store/api';
import type { ReferralInput } from '@/types/referral';

const referralApi = api.injectEndpoints({
  endpoints: (build) => ({
    createReferral: build.mutation<void, ReferralInput>({
      query: (body) => ({ url: '/patient-referrals', method: 'POST', body }),
      // The patient's referral status changes
      invalidatesTags: (_result, _error, { patient_id }) => [
        { type: 'Patient', id: 'LIST' },
        { type: 'Patient', id: patient_id },
      ],
      extraOptions: { showLoading: true, showError: true },
    }),
  }),
});

export const { useCreateReferralMutation } = referralApi;
