import {
  type BaseQueryFn,
  type FetchArgs,
  fetchBaseQuery,
  type FetchBaseQueryError,
} from '@reduxjs/toolkit/query/react';

import { getApiErrorMessage, isUnexpectedApiError } from '@/errors/api-error-message';
import { reportError } from '@/errors/report-error';
import type { RootState } from '@/store';
import { isSessionEndedError, runWithSessionRecovery, sessionTokenSent } from '@/store/api/session-recovery';
import { loadingFinished, loadingStarted } from '@/store/loading-slice';
import { toast } from '@/toast';
import { requestCountryIsoCode } from '@/utils/country';

// Every backend endpoint answers with this envelope
export type ApiResponse<T> = {
  success: boolean;
  data: T;
  info?: PageInfo;
  message?: string;
};

export type PageInfo = {
  current_page: number;
  last_page: number;
  total_count: number;
};

// `patient` switches to the therapist API for health workers. `admin` is the user's organisation admin API;
// `globalAdmin` the fixed one (translations, defined countries, static pages); `phone` the phone lookup.
export type ApiTarget = 'patient' | 'therapist' | 'admin' | 'globalAdmin' | 'phone';

export type ApiArgs = FetchArgs & { target?: ApiTarget };

type ApiExtraOptions = {
  showLoading?: boolean;
  showError?: boolean;
};

export type ApiError =
  // The server answered and refused (`success: false` or an HTTP error): don't retry offline
  | { kind: 'rejected'; status: number | 'REJECTED' | 'CONFIG'; message?: string }
  // The server was not reached (offline, timeout, DNS): offline flows can queue and retry
  | { kind: 'network'; message?: string };

// Per environment; patient/therapist/admin are replaced by the phone lookup's per-country URLs (`phone` slice)
const defaultBaseUrls: Record<ApiTarget, string | undefined> = {
  patient: process.env.EXPO_PUBLIC_PATIENT_API_BASE_URL,
  therapist: process.env.EXPO_PUBLIC_THERAPIST_API_BASE_URL,
  admin: process.env.EXPO_PUBLIC_ADMIN_API_BASE_URL,
  globalAdmin: process.env.EXPO_PUBLIC_ADMIN_API_BASE_URL,
  phone: process.env.EXPO_PUBLIC_PHONE_API_BASE_URL,
};

const resolveBaseUrl = (target: ApiTarget, state: RootState): string | undefined => {
  // A registration in progress talks to the backend its phone lookup found; the saved one (`phone`) is the
  // registered account's, replaced only when the registration completes
  const lookup = state.register.phoneLookup;
  const { phone } = state;
  const perCountry: Partial<Record<ApiTarget, string | null>> = lookup
    ? { patient: lookup.patient_api_url, therapist: lookup.therapist_api_url, admin: lookup.admin_api_url }
    : { patient: phone.patientApiUrl, therapist: phone.therapistApiUrl, admin: phone.adminApiUrl };

  return perCountry[target] || defaultBaseUrls[target];
};

// The session token and the user's country only go to the APIs that issued the token (patient, or therapist for
// health workers): the admin API rejects a patient token ("[Keycloak Guard] Signature verification failed").
const defaultHeaders = (state: RootState, target: ApiTarget): Record<string, string> => {
  const isSessionApi = target === 'patient' || target === 'therapist';
  const accessToken = isSessionApi ? state.session.session?.accessToken : undefined;
  const countryIsoCode = isSessionApi
    ? requestCountryIsoCode({
        accountCountryCode: state.account.countryCode,
        countries: state.country.countries,
        countryId: state.user.profile?.country_id,
        registration: state.register.registration,
      })
    : undefined;

  return {
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
    ...(accessToken && { Authorization: `Bearer ${accessToken}` }),
    ...(countryIsoCode && { country: countryIsoCode }),
  };
};

const rawBaseQuery = fetchBaseQuery({
  baseUrl: '',
  // fetch has no timeout of its own; a hung request would otherwise never reach the offline fallbacks
  timeout: 20_000,
});

const resolveTarget = (target: ApiTarget, state: RootState): ApiTarget =>
  target === 'patient' && state.session.session?.userType === 'phc_worker' ? 'therapist' : target;

// For requests outside RTK Query (file downloads): the base URL and headers the base query would use, or no URL
// when the API isn't configured
export function getApiRequest(target: ApiTarget, state: RootState) {
  const resolved = resolveTarget(target, state);

  return { baseUrl: resolveBaseUrl(resolved, state), headers: defaultHeaders(state, resolved) };
}

const toApiError = (error: FetchBaseQueryError): ApiError => {
  if (typeof error.status === 'number') {
    const message = (error.data as Partial<ApiResponse<unknown>> | undefined)?.message;

    return { kind: 'rejected', status: error.status, message };
  }

  // Not JSON, so not our backend (which always answers with the JSON envelope): a Wi-Fi login page (captive portal),
  // a proxy, or a gateway's HTML error page. The server was never reached, so it's queued and retried like no
  // connection rather than taken as a refusal (which dropped completions and signed the user out).
  if (error.status === 'PARSING_ERROR') {
    return { kind: 'network', message: `${error.originalStatus}: ${error.error}` };
  }

  return { kind: 'network', message: 'error' in error ? error.error : undefined };
};

type BaseQuery = BaseQueryFn<string | ApiArgs, unknown, ApiError, ApiExtraOptions>;

const runQuery: BaseQuery = async (args, api, extraOptions) => {
  const { target = 'patient', ...request } = typeof args === 'string' ? { url: args } : args;
  const state = api.getState() as RootState;
  const resolvedTarget = resolveTarget(target, state);
  const baseUrl = resolveBaseUrl(resolvedTarget, state);

  if (!baseUrl) {
    return {
      error: { kind: 'rejected', status: 'CONFIG', message: `No base URL configured for the ${target} API` },
    };
  }

  // An endpoint may set Authorization (accepting the terms before the session holds one) or country (patient
  // login sends the one chosen at registration) itself
  const headers: Record<string, string> = defaultHeaders(state, resolvedTarget);
  const endpointHeaders =
    request.headers instanceof Headers || Array.isArray(request.headers)
      ? Object.fromEntries(request.headers instanceof Headers ? request.headers.entries() : request.headers)
      : request.headers;

  for (const [name, value] of Object.entries(endpointHeaders ?? {})) {
    if (typeof value === 'string') {
      headers[name] = value;
    }
  }

  const result = await rawBaseQuery({ ...request, headers, url: baseUrl + request.url }, api, extraOptions);

  if (result.error) {
    return { error: toApiError(result.error) };
  }

  const body = result.data as Partial<ApiResponse<unknown>> | undefined;

  if (body && body.success === false) {
    return { error: { kind: 'rejected', status: 'REJECTED', message: body.message } };
  }

  return { data: result.data, meta: result.meta };
};

export const baseQuery: BaseQuery = async (args, api, extraOptions = {}) => {
  if (extraOptions.showLoading) {
    api.dispatch(loadingStarted());
  }

  try {
    const currentState = () => api.getState() as RootState;
    const result = await runWithSessionRecovery(
      async () => runQuery(args, api, extraOptions),
      sessionTokenSent(args, currentState(), api.endpoint),
      () => currentState().session.session?.accessToken || undefined,
    );

    if (result.error) {
      if (isUnexpectedApiError(result.error)) {
        reportError(result.error, { source: 'api', endpoint: api.endpoint });
      }

      if (extraOptions.showError && !isSessionEndedError(result.error, currentState())) {
        toast.error(getApiErrorMessage(result.error));
      }
    }

    return result;
  } finally {
    if (extraOptions.showLoading) {
      api.dispatch(loadingFinished());
    }
  }
};
