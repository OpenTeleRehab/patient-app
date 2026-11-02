import { Button, Text } from '@rneui/themed';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo } from 'react-native';

import { PainLevelInput, SetsRepsInput } from '@/components/activities/assessment';
import { MainScreen } from '@/components/main-screen';
import { useTreatmentActivity } from '@/hooks/use-treatment-activity';
import { routes } from '@/navigation/routes';
import { completeActivity } from '@/store/activity-slice';
import { useAppDispatch } from '@/store/hooks';
import { makeStyles } from '@/theme/make-styles';

const timezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

type Step = 'pain' | 'setsReps';

export default function CompleteExerciseScreen() {
  const { t } = useTranslation();
  const styles = useStyles();
  const dispatch = useAppDispatch();
  const params = useLocalSearchParams<{ id: string; number?: string }>();
  const { activity, isDone } = useTreatmentActivity(Number(params.id));
  const [stepIndex, setStepIndex] = useState(0);
  const [painLevel, setPainLevel] = useState(0);
  const [setsReps, setSetsReps] = useState({ sets: activity?.sets ?? 0, reps: activity?.reps ?? 0 });
  // Set on Submit: a completion queued offline makes the activity done at once, before going back to the exercise,
  // which then shows the results
  const [hasSubmitted, setHasSubmitted] = useState(false);

  if (!activity) {
    return (
      <MainScreen title={t('tab.activities')} onBack={() => router.back()}>
        <Text style={styles.missing}>{t('activity.no.task.for.this.day')}</Text>
      </MainScreen>
    );
  }

  // Already done (e.g. opened again from history): the exercise shows the results
  if (isDone && !hasSubmitted) {
    return <Redirect href={routes.activity('exercise', { id: activity.id ?? '' })} />;
  }

  const steps: Step[] = [
    ...(activity.get_pain_level ? (['pain'] as const) : []),
    ...(activity.include_feedback ? (['setsReps'] as const) : []),
  ];
  const step = steps[stepIndex];
  const isLast = stepIndex === steps.length - 1;
  const stepLabel = `${stepIndex + 1}/${steps.length}`;

  // Focus stays on the button: say which step is now shown
  const goToStep = (target: number) => {
    setStepIndex(target);
    AccessibilityInfo.announceForAccessibility(
      `${t('activity.step', { step: `${target + 1}/${steps.length}` })}, ${t(
        steps[target] === 'pain' ? 'activity.pain_level.question' : 'activity.sets_reps.completed_label',
      )}`,
    );
  };

  const back = () => (stepIndex > 0 ? goToStep(stepIndex - 1) : router.back());

  const submit = async () => {
    setHasSubmitted(true);
    const outcome = await dispatch(
      completeActivity({
        id: activity.id as number,
        pain_level: activity.get_pain_level ? painLevel : null,
        sets: activity.include_feedback ? setsReps.sets : null,
        reps: activity.include_feedback ? setsReps.reps : null,
        timezone: timezone(),
      }),
    ).unwrap();

    if (outcome === 'failed') {
      setHasSubmitted(false);
    } else if (outcome !== 'ignored') {
      // Past the exercise screen too, back to Activities (two router.back() calls would be dropped as a double tap)
      router.dismiss(2);
    }
  };

  return (
    <MainScreen
      footer={
        isLast ? (
          <Button title={t('common.submit')} onPress={submit} />
        ) : (
          <Button title={t('common.next')} onPress={() => goToStep(stepIndex + 1)} />
        )
      }
      title={t('activity.complete_task_number', { number: params.number ?? '' })}
      onBack={back}
    >
      {step === 'pain' && <PainLevelInput step={stepLabel} value={painLevel} onChange={setPainLevel} />}
      {step === 'setsReps' && (
        <SetsRepsInput
          recommendedReps={activity.reps}
          recommendedSets={activity.sets}
          reps={setsReps.reps}
          sets={setsReps.sets}
          step={stepLabel}
          onChange={setSetsReps}
        />
      )}
    </MainScreen>
  );
}

const useStyles = makeStyles((theme) => ({
  missing: {
    color: theme.colors.textSecondary,
    textAlign: 'center',
  },
}));
