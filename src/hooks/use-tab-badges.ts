import { skipToken } from '@reduxjs/toolkit/query/react';

import { useCanSync } from '@/session/use-session';
import { selectTodayActivitySummary } from '@/store/activity-slice';
import { formatLocalIsoDate } from '@/store/api/date-params';
import { useGetPatientAppointmentsQuery, useGetWorkerAppointmentsQuery } from '@/store/api/phc-appointment-api';
import { selectUnreadChatCount } from '@/store/chat-slice';
import { useAppSelector } from '@/store/hooks';
import { selectHasAppointment } from '@/store/indicator-slice';
import { selectIsHealthWorker } from '@/store/session-slice';
import { selectTransfers } from '@/store/transfer-slice';
import { selectProfile } from '@/store/user-slice';
import { TRANSFER_STATUS } from '@/types/transfer';

// Activities come from the saved plan and offline queue, so the badge shows offline and doesn't depend on a screen
// having rendered
export function useTabBadges() {
  const canSync = useCanSync();
  const isHealthWorker = useAppSelector(selectIsHealthWorker);
  const profileId = useAppSelector(selectProfile)?.id;
  const today = useAppSelector((state) => selectTodayActivitySummary(state, formatLocalIsoDate()));
  const hasActivity = !isHealthWorker && today.all > 0 && today.completed < today.all;
  const hasPatientAppointment = useAppSelector(selectHasAppointment);
  const unreadMessages = useAppSelector(selectUnreadChatCount);
  const hasTransfer = useAppSelector((state) =>
    selectTransfers(state).some(
      (transfer) => transfer.to_therapist_id === profileId && transfer.status === TRANSFER_STATUS.INVITED,
    ),
  );

  // The default lists; the Appointments tab asks with its own filters
  const shouldLoadAppointments = canSync && isHealthWorker;
  const { data: withPatients } = useGetPatientAppointmentsQuery(shouldLoadAppointments ? undefined : skipToken);
  const { data: withWorkers } = useGetWorkerAppointmentsQuery(shouldLoadAppointments ? undefined : skipToken);
  const upcomingAppointments = (withPatients?.upcomingAppointments ?? 0) + (withWorkers?.upcomingAppointments ?? 0);

  return {
    hasActivity,
    hasAppointment: isHealthWorker ? upcomingAppointments > 0 : hasPatientAppointment,
    hasTransfer,
    unreadMessages,
  };
}
