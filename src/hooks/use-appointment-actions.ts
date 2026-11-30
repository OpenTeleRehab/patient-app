import { useTranslation } from 'react-i18next';
import { AccessibilityInfo } from 'react-native';

import { confirm } from '@/confirm';
import { allowExactAppointmentReminders } from '@/notifications/appointment-reminder-scheduler';
import { useDeleteAppointmentMutation, useUpdateAppointmentStatusMutation } from '@/store/api/appointment-api';
import type { Appointment } from '@/types/appointment';

export function useAppointmentActions() {
  const { t } = useTranslation();
  const [updateStatus] = useUpdateAppointmentStatusMutation();
  const [deleteAppointment] = useDeleteAppointmentMutation();

  const accept = async (appointment: Appointment) => {
    const isConfirmed = await confirm({
      title: t('appointment.invitation.accept_title'),
      message: t('appointment.are_you_sure_to_accept_invitation'),
      confirmText: t('common.ok'),
      cancelText: t('common.cancel'),
      icon: 'event-available',
    });

    if (!isConfirmed) {
      return false;
    }

    try {
      await updateStatus({ id: appointment.id, status: 'accepted' }).unwrap();
    } catch {
      return false;
    }

    AccessibilityInfo.announceForAccessibility(t('appointment.status.accept'));
    // Its reminder 10 minutes before has to come on time
    allowExactAppointmentReminders();
    return true;
  };

  const decline = async (appointment: Appointment) => {
    const isConfirmed = await confirm({
      title: t('appointment.invitation.reject_title'),
      message: t('appointment.are_you_sure_to_reject_invitation'),
      confirmText: t('common.ok'),
      cancelText: t('common.cancel'),
      icon: 'event-busy',
      destructive: true,
    });

    if (!isConfirmed) {
      return false;
    }

    try {
      await updateStatus({ id: appointment.id, status: 'rejected' }).unwrap();
    } catch {
      return false;
    }

    AccessibilityInfo.announceForAccessibility(t('appointment.status.cancel'));
    return true;
  };

  const cancel = async (appointment: Appointment) => {
    const isConfirmed = await confirm({
      title: t('appointment.cancel.title'),
      message: t('appointment.cancel.content'),
      confirmText: t('common.ok'),
      cancelText: t('common.cancel'),
      icon: 'event-busy',
      destructive: true,
    });

    if (!isConfirmed) {
      return false;
    }

    try {
      await deleteAppointment(appointment.id).unwrap();
    } catch {
      return false;
    }

    AccessibilityInfo.announceForAccessibility(t('appointment.status.cancel'));
    return true;
  };

  return { accept, decline, cancel };
}
