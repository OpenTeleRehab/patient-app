import i18n from '@/i18n';
import type { ApiError } from '@/store/api/base-query';

export function getApiErrorMessage(error: ApiError): string {
  if (error.kind === 'network') {
    return i18n.t('error.message.network.error');
  }

  if (typeof error.status === 'number' && error.status >= 500) {
    return i18n.t('error.message.internal.server');
  }

  return error.message || i18n.t('error.message.generic');
}

// An RTK Query failure from the base query (as opposed to a bug), e.g. in `catch` after `.unwrap()`
export const isApiError = (error: unknown): error is ApiError =>
  typeof error === 'object' &&
  error !== null &&
  'kind' in error &&
  (error.kind === 'rejected' || error.kind === 'network');

// Server faults and broken config are bugs to report; "the server said no" and offline are normal outcomes
export const isUnexpectedApiError = (error: ApiError) =>
  error.kind === 'rejected' && (error.status === 'CONFIG' || (typeof error.status === 'number' && error.status >= 500));

// The server answered and turned the request down (e.g. unknown phone, wrong password), as opposed to
// being unreachable, failing, or a bug: the user can fix it by changing what they entered
export const isRejectedByServer = (error: unknown): error is ApiError =>
  isApiError(error) && error.kind === 'rejected' && !isUnexpectedApiError(error);

// HTTP statuses that may succeed later: the session needs renewing (401), a timeout (408), too many requests (429)
const RETRYABLE_CLIENT_STATUSES = [401, 408, 429];

// A refusal that sending again unchanged won't fix (a 4xx other than the above), so offline queues stop retrying it
export const isPermanentRefusalStatus = (status: number | undefined) =>
  status !== undefined && status >= 400 && status < 500 && !RETRYABLE_CLIENT_STATUSES.includes(status);

// The same for an API error: also the envelope's `success: false`. Network errors, server faults (5xx) and
// missing config are retried.
export const isPermanentRefusal = (error: unknown): error is ApiError =>
  isApiError(error) &&
  error.kind === 'rejected' &&
  (error.status === 'REJECTED' || (typeof error.status === 'number' && isPermanentRefusalStatus(error.status)));

// The patient login's lockout after repeated wrong PINs answers like a refusal, but says nothing about the account
const LOGIN_LOCKOUT_MESSAGE = 'error.login.attempts';

export const isLoginRefusal = (error: unknown) => isPermanentRefusal(error) && error.message !== LOGIN_LOCKOUT_MESSAGE;

// Work the server didn't take but may later, so it's queued rather than lost: unreachable, a server fault, or a 401,
// which sends it once its owner has a session again
export const isKeptForRetry = (error: unknown) =>
  isApiError(error) &&
  (error.kind === 'network' || (typeof error.status === 'number' && (error.status >= 500 || error.status === 401)));

export function getErrorMessage(error: unknown): string {
  return isApiError(error) ? getApiErrorMessage(error) : i18n.t('error.message.generic');
}
