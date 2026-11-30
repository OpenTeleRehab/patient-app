import { getApiErrorMessage, getErrorMessage, isApiError, isUnexpectedApiError } from '@/errors/api-error-message';
import { reportError } from '@/errors/report-error';
import type { RootState } from '@/store';
import type { ApiError } from '@/store/api/base-query';
import { isSessionEndedError } from '@/store/api/session-recovery';
import { DownloadFailedError } from '@/utils/downloads';

// A download made outside RTK Query, as the API error it amounts to: the server answered with `status`, or wasn't
// reached. Undefined for anything else (saving the file on the device, a missing base URL). Download thunks reject
// with it, as `.unwrap()` would only hand the screen a plain copy of the `DownloadFailedError`.
export const downloadApiError = (error: unknown): ApiError | undefined => {
  if (!(error instanceof DownloadFailedError)) {
    return undefined;
  }

  return error.status === undefined ? { kind: 'network' } : { kind: 'rejected', status: error.status };
};

// The message for what a download thunk's `.unwrap()` threw, or undefined when the session ended (the account
// dialog already says it). Reported like API errors: server faults and bugs, not being offline or the server saying no.
export function downloadFailureMessage(
  error: unknown,
  state: RootState,
  context: Record<string, unknown>,
): string | undefined {
  if (!isApiError(error)) {
    reportError(error, context);
    return getErrorMessage(error);
  }

  if (isSessionEndedError(error, state)) {
    return undefined;
  }

  if (isUnexpectedApiError(error)) {
    reportError(error, context);
  }

  return getApiErrorMessage(error);
}
