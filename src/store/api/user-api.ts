import { api } from '@/store/api';
import type { ApiResponse } from '@/store/api/base-query';
import type {
  ChangePasswordPayload,
  HealthWorkerLoginResponse,
  PatientLoginResponse,
  Profile,
  ProfileUpdate,
  TermsDocument,
} from '@/types/user';

type TokenResponse = { token: string };

// For calls made before the user is signed in (registration, terms acceptance at login), when the
// session has no token for the base query to send
const bearer = (accessToken: string) => ({ Authorization: `Bearer ${accessToken}` });

// The server answers with no data, or an empty object, when no document is published
const toTermsDocument = (response: ApiResponse<TermsDocument | null>) => (response.data?.id ? response.data : null);

export const userApi = api.injectEndpoints({
  endpoints: (build) => ({
    // `countryCode` (chosen at registration) goes as the `country` header
    loginPatient: build.mutation<
      PatientLoginResponse,
      { phone: string; pin: string; timezone: string; countryCode: string | null }
    >({
      query: ({ countryCode, ...body }) => ({
        url: '/auth/login',
        method: 'POST',
        body,
        headers: countryCode ? { country: countryCode } : undefined,
      }),
      transformResponse: (response: ApiResponse<PatientLoginResponse>) => response.data,
    }),
    // Also the first registration step for health workers
    loginHealthWorker: build.mutation<HealthWorkerLoginResponse, { email: string; password: string }>({
      query: (body) => ({ url: '/auth/login', method: 'POST', body, target: 'therapist' }),
      transformResponse: (response: ApiResponse<HealthWorkerLoginResponse>) => response.data,
    }),
    logout: build.mutation<void, void>({
      query: () => ({ url: '/auth/logout' }),
    }),
    // `hash` lets Android read the SMS
    sendRegisterCode: build.mutation<void, { to: string; hash?: string; email?: string; countryCode: string }>({
      query: ({ countryCode, ...body }) => ({
        url: '/register/send-code',
        method: 'POST',
        body,
        headers: { country: countryCode },
      }),
      extraOptions: { showLoading: true },
    }),
    verifyRegisterCode: build.mutation<void, { to: string; code: string; email?: string; countryCode: string }>({
      query: ({ countryCode, ...body }) => ({
        url: '/register/verify-code',
        method: 'POST',
        body,
        headers: { country: countryCode },
      }),
      extraOptions: { showLoading: true },
    }),
    // Also accepts the terms and signs in
    setupPin: build.mutation<
      PatientLoginResponse,
      {
        pin: string;
        phone: string;
        otp_code: string;
        language: number;
        term_and_condition_id?: number;
        privacy_and_policy_id?: number;
        countryCode: string;
      }
    >({
      query: ({ countryCode, ...body }) => ({
        url: '/auth/add-new-pin',
        method: 'POST',
        body,
        headers: { country: countryCode },
      }),
      transformResponse: (response: ApiResponse<PatientLoginResponse>) => response.data,
      extraOptions: { showLoading: true },
    }),
    // Health worker profile; `accessToken` during registration, before the session exists
    getHealthWorkerProfile: build.query<Profile, { accessToken?: string; languageId?: number } | void>({
      query: ({ accessToken, languageId } = {}) => ({
        url: '/user/profile',
        params: languageId ? { language_id: languageId } : undefined,
        headers: accessToken ? bearer(accessToken) : undefined,
        target: 'therapist',
      }),
      transformResponse: (response: ApiResponse<Profile>) => response.data,
      providesTags: ['Profile'],
    }),
    // The signed-in patient's profile: its care team changes while they stay signed in (a supplementary health
    // worker or therapist assigned). Patient services older than this endpoint answer 404.
    getPatientProfile: build.query<Profile, void>({
      query: () => ({ url: '/patient/profile' }),
      transformResponse: (response: ApiResponse<Profile>) => response.data,
    }),
    // A GET on the server, but a mutation here so the PIN never sits in the query cache
    comparePin: build.mutation<void, string>({
      query: (pin) => ({ url: '/auth/compare-pin', params: { pin } }),
      extraOptions: { showLoading: true },
    }),
    // Returns a new access token
    changePin: build.mutation<TokenResponse, string>({
      query: (pin) => ({ url: '/auth/change-pin', method: 'POST', body: { pin } }),
      transformResponse: (response: ApiResponse<TokenResponse>) => response.data,
      extraOptions: { showLoading: true },
    }),
    changePassword: build.mutation<void, ChangePasswordPayload>({
      query: (body) => ({ url: '/user/update-password', method: 'PUT', body }),
      extraOptions: { showLoading: true },
    }),
    updatePatientProfile: build.mutation<void, ProfileUpdate & { id: number }>({
      query: ({ id, ...body }) => ({ url: `/patient/${id}`, method: 'PUT', body }),
      invalidatesTags: ['Profile'],
      extraOptions: { showLoading: true },
    }),
    updateHealthWorkerProfile: build.mutation<void, ProfileUpdate>({
      query: (body) => ({ url: '/user/update-information', method: 'PUT', body }),
      invalidatesTags: ['Profile'],
      extraOptions: { showLoading: true },
    }),
    deleteProfile: build.mutation<void, void>({
      query: () => ({ url: '/patient/profile/delete', method: 'DELETE' }),
      extraOptions: { showLoading: true },
    }),
    getTermsOfService: build.query<TermsDocument | null, number>({
      query: (languageId) => ({ url: '/user-term-condition', params: { lang: languageId }, target: 'globalAdmin' }),
      transformResponse: toTermsDocument,
      providesTags: ['TermsAndPolicy'],
    }),
    getPrivacyPolicy: build.query<TermsDocument | null, number>({
      query: (languageId) => ({ url: '/user-privacy-policy', params: { lang: languageId }, target: 'globalAdmin' }),
      transformResponse: toTermsDocument,
      providesTags: ['TermsAndPolicy'],
    }),
    // Both return a new access token; called with the token a login withheld until acceptance
    acceptTermsOfService: build.mutation<TokenResponse, { id: number; accessToken: string }>({
      query: ({ id, accessToken }) => ({
        url: '/auth/accept-term-condition',
        method: 'POST',
        body: { term_and_condition_id: id },
        headers: bearer(accessToken),
      }),
      transformResponse: (response: ApiResponse<TokenResponse>) => response.data,
      extraOptions: { showLoading: true, showError: true },
    }),
    acceptPrivacyPolicy: build.mutation<TokenResponse, { id: number; accessToken: string }>({
      query: ({ id, accessToken }) => ({
        url: '/auth/accept-privacy-policy',
        method: 'POST',
        body: { privacy_and_policy_id: id },
        headers: bearer(accessToken),
      }),
      transformResponse: (response: ApiResponse<TokenResponse>) => response.data,
      extraOptions: { showLoading: true, showError: true },
    }),
    // `kid_theme` 1/0
    enableKidTheme: build.mutation<{ profile: Profile }, number>({
      query: (kidTheme) => ({ url: '/auth/enable-kid-theme', method: 'POST', body: { kid_theme: kidTheme } }),
      transformResponse: (response: ApiResponse<{ profile: Profile }>) => response.data,
      // No full-screen spinner for a switch: the drawer disables it while saving
      extraOptions: { showError: true },
    }),
    // `voip_token`: iOS's PushKit token; the server rings calls on that device with a VoIP push instead of FCM, and
    // clears it when it's left out
    createFirebaseToken: build.mutation<void, { firebase_token: string; device_id: string; voip_token?: string }>({
      query: (body) => ({ url: '/auth/create-firebase-token', method: 'POST', body }),
    }),
    forgotPassword: build.mutation<void, { email: string }>({
      query: (body) => ({ url: '/auth/forgot-password', method: 'POST', body, target: 'therapist' }),
      extraOptions: { showLoading: true },
    }),
  }),
});

export const {
  useGetHealthWorkerProfileQuery,
  useGetTermsOfServiceQuery,
  useGetPrivacyPolicyQuery,
  useEnableKidThemeMutation,
  useForgotPasswordMutation,
} = userApi;
