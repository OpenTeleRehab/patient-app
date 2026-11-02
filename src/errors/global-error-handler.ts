import { reportError } from '@/errors/report-error';

let isInstalled = false;

export function installGlobalErrorHandler() {
  if (isInstalled) {
    return;
  }

  isInstalled = true;

  const defaultHandler = ErrorUtils.getGlobalHandler();

  ErrorUtils.setGlobalHandler((error, isFatal) => {
    reportError(error, { isFatal, source: 'global' });
    defaultHandler(error, isFatal);
  });
}
