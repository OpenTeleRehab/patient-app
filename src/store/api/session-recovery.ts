import type { RootState } from '@/store';
import type { ApiArgs, ApiError } from '@/store/api/base-query';

// A 401 that a new token doesn't fix isn't about the session (a misrouted request, say): without a pause, every
// request would log in again
export const RECOVERY_PAUSE_MS = 60_000;

// A refused login must not start the re-login it may be part of: it would wait for itself
const LOGIN_ENDPOINTS = ['loginPatient', 'loginHealthWorker'];

type SessionRecoverer = () => Promise<unknown>;

let recoverer: SessionRecoverer | undefined;
let running: Promise<void> | undefined;
let pausedUntil = 0;

export function setSessionRecoverer(next: SessionRecoverer) {
  recoverer = next;
}

export function resetSessionRecovery() {
  recoverer = undefined;
  running = undefined;
  pausedUntil = 0;
}

const isRefused = (error: ApiError | undefined) => error?.kind === 'rejected' && error.status === 401;

// The session's token when this request goes out with it. A request with its own token (registration, terms
// acceptance) says nothing about the session.
export function sessionTokenSent(args: string | ApiArgs, state: RootState, endpoint: string) {
  const { target = 'patient', headers }: Partial<ApiArgs> = typeof args === 'string' ? {} : args;
  const isSessionApi = target === 'patient' || target === 'therapist';

  if (!isSessionApi || LOGIN_ENDPOINTS.includes(endpoint) || new Headers(headers as HeadersInit).has('Authorization')) {
    return undefined;
  }

  return state.session.session?.accessToken || undefined;
}

// The session expired dialog already says it
export const isSessionEndedError = (error: ApiError, state: RootState) => isRefused(error) && !state.session.session;

// Requests refused together share one login, so the user sees one dialog
function recoverOnce(recover: SessionRecoverer) {
  running ??= Promise.resolve()
    .then(recover)
    .then(
      () => undefined,
      () => undefined,
    )
    .finally(() => {
      running = undefined;
    });

  return running;
}

// The login decides, not the caller: a late push about an account since reactivated mustn't sign anyone out
export async function recheckSession() {
  if (recoverer) {
    await recoverOnce(recoverer);
  }
}

// What the login decided shows in the session: a new token, none (signed out), or the same one (no verdict)
export async function runWithSessionRecovery<R extends { error?: ApiError }>(
  run: () => Promise<R>,
  sentToken: string | undefined,
  getCurrentToken: () => string | undefined,
): Promise<R> {
  const result = await run();

  if (!sentToken || !isRefused(result.error) || !getCurrentToken()) {
    return result;
  }

  if (getCurrentToken() === sentToken) {
    if (!recoverer || Date.now() < pausedUntil) {
      return result;
    }

    await recoverOnce(recoverer);

    const renewedToken = getCurrentToken();

    if (!renewedToken || renewedToken === sentToken) {
      return result;
    }
  }

  const retried = await run();

  if (isRefused(retried.error)) {
    pausedUntil = Date.now() + RECOVERY_PAUSE_MS;
  }

  return retried;
}
