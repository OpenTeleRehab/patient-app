import { appointmentApi } from '@/store/api/appointment-api';
import { selectUpcomingAppointments } from '@/store/appointment-slice';
import { useAppSelector } from '@/store/hooks';
import type { Appointment } from '@/types/appointment';

// All pages share one cache entry (serializeQueryArgs), so any argument selects it
const selectLoadedAppointments = appointmentApi.endpoints.getAppointments.select(undefined);

// Falls back to the persisted first page for Home's link and offline
export function useAppointment(id: number): Appointment | undefined {
  const loaded = useAppSelector((state) => selectLoadedAppointments(state).data?.appointments);
  const saved = useAppSelector(selectUpcomingAppointments);

  return loaded?.find((appointment) => appointment.id === id) ?? saved.find((appointment) => appointment.id === id);
}
