import { useEffect } from 'react';

import { useResumeCount } from '@/hooks/use-resume-count';
import { rebuildAppointmentReminders } from '@/notifications/appointment-reminder-scheduler';
import { selectUpcomingAppointments } from '@/store/appointment-slice';
import { useAppSelector } from '@/store/hooks';
import { selectPhcUpcomingWithPatients, selectPhcUpcomingWithWorkers } from '@/store/phc-upcoming-slice';
import { selectPatientPhcWorkers, selectTherapists } from '@/store/therapist-slice';
import { selectMessages } from '@/store/translation-slice';
import { selectProfile } from '@/store/user-slice';

// With the app open: rebuilt whenever what the reminders are made of changes (the saved lists, refreshed by Home, the
// Appointments tabs, the health worker's tab badges and pushes; the names; the language; the account), and on each
// return to the app, since one rebuilt then may have passed its time. With the app closed, appointment pushes rebuild
// them.
export function AppointmentReminders() {
  const resumeCount = useResumeCount();
  const appointments = useAppSelector(selectUpcomingAppointments);
  const withPatients = useAppSelector(selectPhcUpcomingWithPatients);
  const withWorkers = useAppSelector(selectPhcUpcomingWithWorkers);
  const therapists = useAppSelector(selectTherapists);
  const phcWorkers = useAppSelector(selectPatientPhcWorkers);
  // The messages rather than the language id: a switch changes the id first and the messages arrive later, so a
  // rebuild on the id still wrote the old language
  const messages = useAppSelector(selectMessages);
  const profile = useAppSelector(selectProfile);
  const profileKey = profile ? `${profile.type}-${profile.id}` : undefined;

  useEffect(() => {
    rebuildAppointmentReminders();
  }, [appointments, withPatients, withWorkers, therapists, phcWorkers, messages, profileKey, resumeCount]);

  return null;
}
