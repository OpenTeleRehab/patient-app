import { useTranslation } from 'react-i18next';

import { alert, confirm } from '@/confirm';
import { getErrorMessage, isApiError, isRejectedByServer } from '@/errors/api-error-message';
import { allowExactAppointmentReminders } from '@/notifications/appointment-reminder-scheduler';
import { api } from '@/store/api';
import {
  useAcceptWorkerAppointmentMutation,
  useDeclineWorkerAppointmentMutation,
  useDeletePatientAppointmentMutation,
  useDeleteWorkerAppointmentMutation,
  useUpdatePatientAppointmentStatusMutation,
} from '@/store/api/phc-appointment-api';
import { isSessionEndedError } from '@/store/api/session-recovery';
import { useAppDispatch, useAppStore } from '@/store/hooks';
import { toast } from '@/toast';
import { isPastAppointment, type PhcAppointmentItem } from '@/utils/phc-appointment';

export function usePhcAppointmentActions() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const store = useAppStore();
  const [updatePatientStatus] = useUpdatePatientAppointmentStatusMutation();
  const [acceptWorker] = useAcceptWorkerAppointmentMutation();
  const [declineWorker] = useDeclineWorkerAppointmentMutation();
  const [deletePatient] = useDeletePatientAppointmentMutation();
  const [deleteWorker] = useDeleteWorkerAppointmentMutation();

  const run = async (
    item: PhcAppointmentItem,
    options: { title: string; message: string; icon: string; destructive?: boolean; success: string },
    action: () => Promise<unknown>,
  ) => {
    const isConfirmed = await confirm({
      title: options.title,
      message: options.message,
      confirmText: t('common.ok'),
      cancelText: t('common.cancel'),
      icon: options.icon,
      destructive: options.destructive,
    });

    if (!isConfirmed) {
      return false;
    }

    // It may have started while the dialog was open
    if (isPastAppointment(item)) {
      dispatch(api.util.invalidateTags(['PhcAppointment']));
      await alert({ variant: 'error', title: options.title, message: t('error_message.appointment_started') });
      return false;
    }

    try {
      await action();
    } catch (error) {
      // Signed out by it (the account was disabled): the account dialog says so
      if (isApiError(error) && isSessionEndedError(error, store.getState())) {
        return false;
      }

      // A refusal's message is a translation key
      await alert({
        variant: 'error',
        title: options.title,
        message: isRejectedByServer(error) && error.message ? t(error.message) : getErrorMessage(error),
      });

      return false;
    }

    toast.success(options.success);
    return true;
  };

  const accept = async (item: PhcAppointmentItem) => {
    const isAccepted = await run(
      item,
      {
        title: t('phc.appointment.invitation.accept'),
        message: t('phc.appointment.invitation.accept.confirm_message'),
        icon: 'event-available',
        success: t('phc.appointment.message.accept_success'),
      },
      () =>
        item.kind === 'patient'
          ? updatePatientStatus({ id: item.appointment.id, therapist_status: 'accepted' }).unwrap()
          : acceptWorker(item.appointment.id).unwrap(),
    );

    if (isAccepted) {
      // Its reminder 10 minutes before has to come on time
      allowExactAppointmentReminders();
    }

    return isAccepted;
  };

  const decline = (item: PhcAppointmentItem) =>
    run(
      item,
      {
        title: t('phc.appointment.invitation.decline'),
        message: t('phc.appointment.invitation.decline.confirm_message'),
        icon: 'event-busy',
        destructive: true,
        success: t('phc.appointment.message.decline_success'),
      },
      () =>
        item.kind === 'patient'
          ? updatePatientStatus({ id: item.appointment.id, therapist_status: 'rejected' }).unwrap()
          : declineWorker(item.appointment.id).unwrap(),
    );

  const cancel = (item: PhcAppointmentItem) =>
    run(
      item,
      {
        title: t('phc.appointment.cancel'),
        message: t('phc.appointment.cancel.confirm_message'),
        icon: 'event-busy',
        destructive: true,
        success: t('phc.appointment.message.cancel_success'),
      },
      () =>
        item.kind === 'patient'
          ? deletePatient(item.appointment.id).unwrap()
          : deleteWorker(item.appointment.id).unwrap(),
    );

  return { accept, decline, cancel };
}
