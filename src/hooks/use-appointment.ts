import { useEffect, useState } from 'react';

import { useCanSync } from '@/session/use-session';
import { appointmentApi, findAppointment } from '@/store/api/appointment-api';
import { selectUpcomingAppointments } from '@/store/appointment-slice';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import type { Appointment } from '@/types/appointment';

// All pages share one cache entry (serializeQueryArgs), so any argument selects it
const selectLoadedAppointments = appointmentApi.endpoints.getAppointments.select(undefined);

// Falls back to the persisted first page for Home's link and offline
export function useAppointment(id: number): Appointment | undefined {
  const loaded = useAppSelector((state) => selectLoadedAppointments(state).data?.appointments);
  const saved = useAppSelector(selectUpcomingAppointments);

  return loaded?.find((appointment) => appointment.id === id) ?? saved.find((appointment) => appointment.id === id);
}

// For a screen a notification opens, maybe before the list has the appointment. Only one missing when the screen opens
// is looked for, not one just cancelled on it.
export function useFindAppointment(id: number) {
  const dispatch = useAppDispatch();
  const canSync = useCanSync();
  const appointment = useAppointment(id);
  const [wasMissing] = useState(!appointment);
  const [isSearched, setIsSearched] = useState(false);

  useEffect(() => {
    if (!wasMissing || !canSync) {
      return;
    }

    let isCancelled = false;

    dispatch(findAppointment(id)).finally(() => {
      if (!isCancelled) {
        setIsSearched(true);
      }
    });

    return () => {
      isCancelled = true;
    };
  }, [canSync, dispatch, id, wasMissing]);

  return { appointment, isSearching: !appointment && wasMissing && canSync && !isSearched };
}
