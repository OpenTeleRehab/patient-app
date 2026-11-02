import { recordToCrashlytics } from '@/errors/crashlytics';

// Uncaught JS errors (`source: 'global'`) are already recorded as fatal by Crashlytics' own handler
export function reportError(error: unknown, context?: Record<string, unknown>) {
  if (__DEV__) {
    console.error('[reportError]', error, context ?? '');
  }

  if (context?.source !== 'global') {
    recordToCrashlytics(error, context);
  }
}
