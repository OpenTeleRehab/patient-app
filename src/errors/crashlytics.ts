import { isRunningInExpoGo } from 'expo';

type CrashlyticsModule = typeof import('@react-native-firebase/crashlytics');

let crashlytics: { module: CrashlyticsModule; instance: ReturnType<CrashlyticsModule['getCrashlytics']> } | undefined;

// React Native Firebase throws on import in Expo Go. On loading, Crashlytics installs its own handler for uncaught JS
// errors, which records them as fatal and hands them on to ours. Never rejects: the entry starts it without waiting.
export async function startCrashlytics() {
  if (isRunningInExpoGo() || crashlytics) {
    return;
  }

  try {
    const module = await import('@react-native-firebase/crashlytics');

    crashlytics = { module, instance: module.getCrashlytics() };
  } catch (error) {
    if (__DEV__) {
      console.warn('[crashlytics] not started', error);
    }
  }
}

// Nothing about the user is attached: who uses the service is private
export function recordToCrashlytics(error: unknown, context?: Record<string, unknown>) {
  if (!crashlytics) {
    return;
  }

  const { module, instance } = crashlytics;

  if (context) {
    module.log(instance, JSON.stringify(context));
  }

  module.recordError(instance, toError(error));
}

// API failures and other thrown values aren't always Errors; Crashlytics needs one (with a stack)
function toError(error: unknown): Error {
  if (error instanceof Error) {
    return error;
  }

  if (error && typeof error === 'object') {
    const { kind, status, message } = error as { kind?: string; status?: unknown; message?: string };

    if (kind) {
      return new Error(`API ${kind} ${String(status ?? '')}: ${message ?? ''}`.trim());
    }
  }

  return new Error(typeof error === 'string' ? error : JSON.stringify(error));
}
