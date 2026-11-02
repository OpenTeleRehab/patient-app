import { useEffect, useMemo } from 'react';

import { useResumeCount } from '@/hooks/use-resume-count';
import { cancelActivityReminders, scheduleActivityReminders } from '@/notifications/activity-reminder-scheduler';
import { selectTodayActivitySummary, selectTreatmentPlan } from '@/store/activity-slice';
import { formatLocalIsoDate } from '@/store/api/date-params';
import { useAppSelector } from '@/store/hooks';
import { selectMessages } from '@/store/translation-slice';
import { selectProfile } from '@/store/user-slice';

// Scheduled from the saved plan, so they also come offline and with the app closed. Rebuilt on each return to the
// app too: the 14 days ahead would otherwise run out for someone who never closes it, and today moves on.
// For the saved profile rather than the session, as the appointment reminders: they're rebuilt while signed out too
// (logout keeps the account), and cancelled once the account is forgotten (deleted) or a health worker's.
export function ActivityReminders() {
  const profile = useAppSelector(selectProfile);
  const resumeCount = useResumeCount();
  const plan = useAppSelector(selectTreatmentPlan);
  const today = formatLocalIsoDate();
  const todaySummary = useAppSelector((state) => selectTodayActivitySummary(state, today));
  // The text is translated when scheduled. Only the strings used: the messages object is replaced on every
  // translation fetch, and the language id changes before the new messages arrive.
  const title = useAppSelector((state) => selectMessages(state)['tab.activities']);
  const body = useAppSelector((state) => selectMessages(state)['activity.reminder.message']);
  const isPatient = !!profile && profile.type !== 'phc_worker';
  // On a shared phone the saved plan is still the previous patient's until the new one's loads
  const isOwnPlan = !!plan && plan.patient_id === profile?.id;
  const todayLeft = isOwnPlan ? todaySummary.all - todaySummary.completed : 0;

  const activitiesByDay = useMemo(() => {
    const counts: Record<string, number> = {};

    if (isOwnPlan) {
      plan.activities.forEach((activity) => {
        counts[activity.date] = (counts[activity.date] ?? 0) + 1;
      });
    }

    counts[today] = todayLeft;
    return counts;
  }, [isOwnPlan, plan, today, todayLeft]);

  useEffect(() => {
    if (isPatient) {
      scheduleActivityReminders(activitiesByDay);
    } else {
      cancelActivityReminders();
    }
  }, [activitiesByDay, body, isPatient, resumeCount, title]);

  return null;
}
