import { Button, Icon, Text, useTheme } from '@rneui/themed';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { SatisfactionInput } from '@/components/activities/assessment';
import { completedTitle, completionIcon } from '@/components/activities/completion';
import { GoalChart, type GoalPoint } from '@/components/activities/goal-chart';
import { Stack } from '@/components/layout';
import { MainScreen } from '@/components/main-screen';
import { ReadAloudButton } from '@/components/read-aloud-button';
import { FontWeight, Spacing } from '@/constants/theme';
import { completeGoal, selectOfflineGoals, selectTreatmentPlan } from '@/store/activity-slice';
import { formatLocalIsoDate } from '@/store/api/date-params';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { selectProfile } from '@/store/user-slice';
import { makeStyles } from '@/theme/make-styles';

// A goal entry has no id of its own: `id` is the goal and `date` the day
export default function GoalDetailScreen() {
  const { t } = useTranslation();
  const styles = useStyles();
  const { theme } = useTheme();
  const dispatch = useAppDispatch();
  const params = useLocalSearchParams<{ id: string; date?: string; number?: string }>();
  const goalId = Number(params.id);
  const plan = useAppSelector(selectTreatmentPlan);
  const offlineGoals = useAppSelector(selectOfflineGoals);
  const isKidTheme = !!useAppSelector(selectProfile)?.kid_theme;
  const goal = plan?.activities.find(
    (item) => item.type === 'goal' && item.activity_id === goalId && item.date === params.date,
  );
  const queued = goal
    ? offlineGoals.find((item) => item.activity_id === goalId && item.week === goal.week && item.day === goal.day)
    : undefined;
  const completion = goal?.completed ? 'synced' : queued ? 'queued' : undefined;
  const isDone = !!completion;
  const [satisfaction, setSatisfaction] = useState(5);

  if (!goal || !plan) {
    return (
      <MainScreen title={t('tab.activities')} onBack={() => router.back()}>
        <Text style={styles.missing}>{t('activity.no.task.for.this.day')}</Text>
      </MainScreen>
    );
  }

  const value = goal.completed ? (goal.satisfaction ?? 0) : (queued?.satisfaction ?? satisfaction);
  const number = params.number ?? '';

  const ratingOf = (week: number, day?: number) => {
    const matches = (item: { week: number; day: number }) =>
      item.week === week && (day === undefined || item.day === day);
    const done = plan.activities.find(
      (item) => item.type === 'goal' && item.activity_id === goalId && !!item.completed && matches(item),
    );
    const offline = offlineGoals.find((item) => item.activity_id === goalId && matches(item));

    return done ? (done.satisfaction ?? 0) : offline ? offline.satisfaction : null;
  };

  const weeks = plan.total_of_weeks ?? 1;
  const points: GoalPoint[] = [];

  for (let week = 1; week <= weeks; week++) {
    if (goal.frequency === 'weekly') {
      points.push({ label: week, value: ratingOf(week) });
    } else {
      for (let day = 1; day <= 7; day++) {
        points.push({ label: (week - 1) * 7 + day, value: ratingOf(week, day) });
      }
    }
  }

  const complete = async () => {
    const outcome = await dispatch(
      completeGoal({
        goal_id: goal.activity_id,
        treatment_plan_id: goal.treatment_plan_id ?? plan.id,
        week: goal.week,
        day: goal.day,
        satisfaction,
      }),
    ).unwrap();

    if (outcome === 'sent' || outcome === 'queued') {
      router.back();
    }
  };

  return (
    <MainScreen
      footer={
        <Button
          disabled={isDone || goal.date > formatLocalIsoDate()}
          icon={completionIcon(completion)}
          title={
            isDone
              ? completedTitle(t('activity.completed_task_number', { number }), completion, t)
              : t('activity.complete_task_number', { number })
          }
          onPress={complete}
        />
      }
      headerRight={
        <ReadAloudButton
          color={theme.colors.white}
          texts={[goal.title, t('activity.goal.detail.question'), String(value)]}
        />
      }
      title={t('tab.activities')}
      onBack={() => router.back()}
    >
      <Stack space={Spacing.four}>
        {isKidTheme ? (
          <Image
            contentFit="contain"
            source={require('@/assets/images/activities/quacker-goal.png')}
            style={styles.picture}
          />
        ) : (
          <View accessible style={styles.iconHeader}>
            <Icon color={theme.colors.white} name="bullseye-arrow" size={88} type="material-community" />
            <Text style={styles.iconLabel}>{t('activity.goal.satisfaction')}</Text>
            {!!goal.frequency && <Text style={styles.iconDetail}>{t(`activity.goal.${goal.frequency}`)}</Text>}
          </View>
        )}
        <Text accessibilityRole="header" style={styles.title}>
          {goal.title}
        </Text>
        <SatisfactionInput disabled={isDone} value={value} onChange={setSatisfaction} />
        <GoalChart
          focusIndex={goal.frequency === 'weekly' ? goal.week - 1 : (goal.week - 1) * 7 + goal.day - 1}
          points={points}
          unit={goal.frequency === 'weekly' ? 'week' : 'day'}
        />
      </Stack>
    </MainScreen>
  );
}

const useStyles = makeStyles((theme) => ({
  missing: {
    color: theme.colors.textSecondary,
    textAlign: 'center',
  },
  // The negative margins cancel the page's padding, so the banner runs edge to edge under the header
  picture: {
    backgroundColor: theme.colors.inputBackground,
    height: 220,
    marginHorizontal: -Spacing.three,
    marginTop: -Spacing.three,
  },
  iconHeader: {
    alignItems: 'center',
    backgroundColor: theme.colors.primary,
    gap: Spacing.one,
    justifyContent: 'center',
    marginHorizontal: -Spacing.three,
    marginTop: -Spacing.three,
    minHeight: 220,
    padding: Spacing.three,
  },
  iconLabel: {
    color: theme.colors.white,
    fontSize: 18,
    fontWeight: FontWeight.bold,
  },
  iconDetail: {
    color: theme.colors.white,
  },
  title: {
    color: theme.colors.text,
    fontSize: 22,
    fontWeight: FontWeight.bold,
    textAlign: 'center',
  },
}));
