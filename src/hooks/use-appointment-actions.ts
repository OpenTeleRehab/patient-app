import { useTranslation } from 'react-i18next';
import { AccessibilityInfo } from 'react-native';

import { alert, confirm } from '@/confirm';
import { getErrorMessage, isApiError, isRejectedByServer } from '@/errors/api-error-message';
import { allowExactAppointmentReminders } from '@/notifications/appointment-reminder-scheduler';
import {
  reloadAppointments,
  useDeleteAppointmentMutation,
  useUpdateAppointmentStatusMutation,
} from '@/store/api/appointment-api';
import { isSessionEndedError } from '@/store/api/session-recovery';
import { useAppDispatch, useAppStore } from '@/store/hooks';
import type { Appointment } from '@/types/appointment';
import { hasStarted } from '@/utils/appointment';

export function useAppointmentActions() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const store = useAppStore();
  const [updateStatus] = useUpdateAppointmentStatusMutation();
  const [deleteAppointment] = useDeleteAppointmentMutation();

  const run = async (
    appointment: Appointment,
    options: { title: string; message: string; icon: string; destructive?: boolean; announcement: string },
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
    if (hasStarted(appointment)) {
      reloadAppointments(dispatch);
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

      // A refusal's message is a translation key (e.g. error_message.appointment_started)
      await alert({
        variant: 'error',
        title: options.title,
        message: isRejectedByServer(error) && error.message ? t(error.message) : getErrorMessage(error),
      });

      return false;
    }

    AccessibilityInfo.announceForAccessibility(options.announcement);
    return true;
  };

  const accept = async (appointment: Appointment) => {
    const isAccepted = await run(
      appointment,
      {
        title: t('appointment.invitation.accept_title'),
        message: t('appointment.are_you_sure_to_accept_invitation'),
        icon: 'event-available',
        announcement: t('appointment.status.accept'),
      },
      () => updateStatus({ id: appointment.id, status: 'accepted' }).unwrap(),
    );

    if (isAccepted) {
      // Its reminder 10 minutes before has to come on time
      allowExactAppointmentReminders();
    }

    return isAccepted;
  };

  const decline = (appointment: Appointment) =>
    run(
      appointment,
      {
        title: t('appointment.invitation.reject_title'),
        message: t('appointment.are_you_sure_to_reject_invitation'),
        icon: 'event-busy',
        destructive: true,
        announcement: t('appointment.status.cancel'),
      },
      () => updateStatus({ id: appointment.id, status: 'rejected' }).unwrap(),
    );

  const cancel = (appointment: Appointment) =>
    run(
      appointment,
      {
        title: t('appointment.cancel.title'),
        message: t('appointment.cancel.content'),
        icon: 'event-busy',
        destructive: true,
        announcement: t('appointment.status.cancel'),
      },
      () => deleteAppointment(appointment.id).unwrap(),
    );

  return { accept, decline, cancel };
}
