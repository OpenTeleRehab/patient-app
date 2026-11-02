import { selectActivityCompletion, selectOfflineActivities, selectTreatmentPlan } from '@/store/activity-slice';
import { useAppSelector } from '@/store/hooks';
import type { TreatmentActivity } from '@/types/activity';

type ExerciseResult = { painLevel: number; sets: number; reps: number };

export function useTreatmentActivity(id: number) {
  const plan = useAppSelector(selectTreatmentPlan);
  const activity: TreatmentActivity | undefined = plan?.activities.find((item) => item.id === id);
  const completion = useAppSelector((state) => (activity ? selectActivityCompletion(state, activity) : undefined));
  const isDone = !!completion;
  const queued = useAppSelector(selectOfflineActivities).find((item) => item.id === id);

  const result: ExerciseResult | undefined = !activity
    ? undefined
    : activity.completed
      ? {
          painLevel: activity.pain_level ?? 0,
          sets: activity.completed_sets ?? 0,
          reps: activity.completed_reps ?? 0,
        }
      : queued
        ? { painLevel: queued.pain_level ?? 0, sets: queued.sets ?? 0, reps: queued.reps ?? 0 }
        : undefined;

  return { activity, isDone, completion, result };
}
