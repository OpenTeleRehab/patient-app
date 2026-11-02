import { alert } from '@/confirm';
import { getErrorMessage, isApiError, isRejectedByServer } from '@/errors/api-error-message';
import { reportError } from '@/errors/report-error';
import i18n from '@/i18n';
import type { UserType } from '@/store/session-slice';
import { phoneRefusalKey } from '@/utils/phone-number';

export const showPatientRegisterError = (error: unknown) =>
  showRegisterError(error, i18n.t(phoneRefusalKey(isApiError(error) ? error.message : undefined)), 'patient');

export async function showRegisterError(error: unknown, rejectedMessage: string, role: UserType) {
  if (!isApiError(error)) {
    reportError(error, { screen: 'register', role });
  }

  await alert({
    variant: 'error',
    title: i18n.t('common.register'),
    message: isRejectedByServer(error) ? rejectedMessage : getErrorMessage(error),
  });
}
