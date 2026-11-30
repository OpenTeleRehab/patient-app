import { Button, Text, useTheme } from '@rneui/themed';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, View } from 'react-native';

import { PainLevelInput, SetsRepsInput } from '@/components/activities/assessment';
import { completedTitle, completionIcon } from '@/components/activities/completion';
import { MediaStrip } from '@/components/activities/media-strip';
import type { MediaFile } from '@/components/activities/media-viewer';
import { Stack } from '@/components/layout';
import { MainScreen } from '@/components/main-screen';
import { ReadAloudButton } from '@/components/read-aloud-button';
import { SegmentedControl } from '@/components/segmented-control';
import { FontWeight, Spacing } from '@/constants/theme';
import { useTreatmentActivity } from '@/hooks/use-treatment-activity';
import { routes } from '@/navigation/routes';
import { completeActivity } from '@/store/activity-slice';
import { formatLocalIsoDate } from '@/store/api/date-params';
import { useAppDispatch } from '@/store/hooks';
import { makeStyles } from '@/theme/make-styles';

const timezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export default function ExerciseDetailScreen() {
  const { t } = useTranslation();
  const styles = useStyles();
  const { theme } = useTheme();
  const dispatch = useAppDispatch();
  const params = useLocalSearchParams<{ id: string; number?: string }>();
  const { activity, isDone, completion, result } = useTreatmentActivity(Number(params.id));
  const [tab, setTab] = useState<'detail' | 'results'>('detail');
  const [resultIndex, setResultIndex] = useState(0);

  if (!activity) {
    return (
      <MainScreen title={t('tab.activities')} onBack={() => router.back()}>
        <Text style={styles.missing}>{t('activity.no.task.for.this.day')}</Text>
      </MainScreen>
    );
  }

  const number = params.number ?? '';
  const hasFeedback = !!activity.include_feedback || !!activity.get_pain_level;
  const setsAndReps =
    (activity.sets ?? 0) > 0
      ? t('activity.number_of_sets_and_reps', { sets: activity.sets, reps: activity.reps })
      : undefined;
  const information = activity.additional_information?.trim();
  const isFuture = activity.date > formatLocalIsoDate();
  // The results are shown a step at a time, as they were answered (complete-exercise)
  const resultSteps = [
    ...(activity.get_pain_level ? (['pain'] as const) : []),
    ...(activity.include_feedback ? (['setsReps'] as const) : []),
  ];
  const resultStep = resultSteps[Math.min(resultIndex, resultSteps.length - 1)];
  const resultStepLabel = `${resultSteps.indexOf(resultStep) + 1}/${resultSteps.length}`;
  // Focus stays on the button: say which step is now shown
  const goToResult = (target: number) => {
    setResultIndex(target);
    AccessibilityInfo.announceForAccessibility(
      `${t('activity.step', { step: `${target + 1}/${resultSteps.length}` })}, ${t(
        resultSteps[target] === 'pain' ? 'activity.pain_level.question' : 'activity.sets_reps.completed_label',
      )}`,
    );
  };

  const resultFooter =
    resultSteps.length > 1 ? (
      resultIndex === 0 ? (
        <Button title={t('common.next')} onPress={() => goToResult(1)} />
      ) : (
        <Button title={t('activity.previous')} onPress={() => goToResult(0)} />
      )
    ) : undefined;

  const speech = [
    activity.title,
    ...(setsAndReps ? [setsAndReps] : []),
    ...(activity.additional_fields ?? []).flatMap((field) => [field.field, field.value]),
    ...(information ? [t('activity.additional_information'), information] : []),
  ];

  const complete = async () => {
    if (hasFeedback) {
      router.push(routes.completeExercise(activity.id ?? '', number));
      return;
    }

    const outcome = await dispatch(completeActivity({ id: activity.id as number, timezone: timezone() })).unwrap();

    if (outcome === 'sent' || outcome === 'queued') {
      router.back();
    }
  };

  return (
    <MainScreen
      footer={
        tab === 'results' ? (
          resultFooter
        ) : (
          <Button
            disabled={isDone || isFuture}
            icon={completionIcon(completion)}
            title={
              isDone
                ? completedTitle(t('activity.completed_task_number', { number }), completion, t)
                : t('activity.complete_task_number', { number })
            }
            onPress={complete}
          />
        )
      }
      headerRight={tab === 'detail' ? <ReadAloudButton color={theme.colors.white} texts={speech} /> : undefined}
      title={t('tab.activities')}
      onBack={() => router.back()}
    >
      <Stack space={Spacing.three}>
        {isDone && hasFeedback ? (
          <SegmentedControl
            accessibilityLabel={t('activity.task_detail')}
            options={[
              { value: 'detail', label: t('activity.task_detail'), icon: 'information-outline' },
              { value: 'results', label: t('activity.results'), icon: 'chart-box-outline' },
            ]}
            value={tab}
            onChange={setTab}
          />
        ) : null}

        {tab === 'detail' ? (
          <>
            <MediaStrip files={(activity.files as MediaFile[] | undefined) ?? []} horizontalInset={Spacing.three} />
            <Text accessibilityRole="header" style={styles.title}>
              {activity.title}
            </Text>
            {!!setsAndReps && <Text style={styles.setsAndReps}>{setsAndReps}</Text>}
            {activity.additional_fields?.map((field, index) => (
              <View key={`${field.field}-${index}`} style={styles.field}>
                <Text style={styles.fieldName}>{field.field}</Text>
                <Text style={styles.text}>{field.value}</Text>
              </View>
            ))}
            {!!information && (
              <View style={styles.field}>
                <Text accessibilityRole="header" style={styles.sectionTitle}>
                  {t('activity.additional_information')}
                </Text>
                <Text style={styles.text}>{information}</Text>
              </View>
            )}
          </>
        ) : (
          result && (
            <>
              {resultStep === 'pain' && (
                <PainLevelInput disabled step={resultStepLabel} value={result.painLevel} onChange={() => {}} />
              )}
              {resultStep === 'setsReps' && (
                <SetsRepsInput
                  disabled
                  recommendedReps={activity.reps}
                  recommendedSets={activity.sets}
                  reps={result.reps}
                  sets={result.sets}
                  step={resultStepLabel}
                  onChange={() => {}}
                />
              )}
            </>
          )
        )}
      </Stack>
    </MainScreen>
  );
}

const useStyles = makeStyles((theme) => ({
  missing: {
    color: theme.colors.textSecondary,
    textAlign: 'center',
  },
  title: {
    color: theme.colors.text,
    fontSize: 22,
    fontWeight: FontWeight.bold,
    textAlign: 'center',
  },
  setsAndReps: {
    color: theme.colors.text,
    fontSize: 18,
    textAlign: 'center',
  },
  field: {
    gap: Spacing.one,
  },
  fieldName: {
    color: theme.colors.text,
    fontSize: 16,
    fontWeight: FontWeight.bold,
  },
  sectionTitle: {
    borderBottomColor: theme.colors.primary,
    borderBottomWidth: 2,
    color: theme.colors.text,
    fontSize: 18,
    fontWeight: FontWeight.bold,
    paddingBottom: Spacing.one,
  },
  text: {
    color: theme.colors.text,
    fontSize: 16,
    lineHeight: 24,
  },
}));
