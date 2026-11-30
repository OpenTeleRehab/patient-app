import { Button, Text, useTheme } from '@rneui/themed';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, View } from 'react-native';
import { useSharedValue, withTiming } from 'react-native-reanimated';

import { ActivityPager } from '@/components/activities/activity-pager';
import { completedTitle, completionIcon } from '@/components/activities/completion';
import {
  type AnswerValue,
  isAnswered,
  isNumberAnswerValid,
  QuestionInput,
  questionSpeech,
} from '@/components/activities/question-input';
import { Stack } from '@/components/layout';
import { MainScreen } from '@/components/main-screen';
import { ReadAloudButton } from '@/components/read-aloud-button';
import { FontWeight, Spacing } from '@/constants/theme';
import { useTreatmentActivity } from '@/hooks/use-treatment-activity';
import { completeQuestionnaire, selectOfflineQuestionnaireAnswers } from '@/store/activity-slice';
import { formatLocalIsoDate } from '@/store/api/date-params';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { makeStyles } from '@/theme/make-styles';
import type { Question, SubmittedAnswer } from '@/types/activity';

const timezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

type Answers = Record<string, AnswerValue>;

export default function QuestionnaireDetailScreen() {
  const { t } = useTranslation();
  const styles = useStyles();
  const { theme } = useTheme();
  const dispatch = useAppDispatch();
  const params = useLocalSearchParams<{ id: string; number?: string }>();
  const id = Number(params.id);
  const { activity, isDone, completion } = useTreatmentActivity(id);
  const queued = useAppSelector(selectOfflineQuestionnaireAnswers).find((item) => item.id === id);
  const [index, setIndex] = useState(0);
  // In questions, animated so the pager's arrow slides to the question shown
  const progress = useSharedValue(0);
  const [answers, setAnswers] = useState<Answers>(() =>
    queued
      ? queued.answers
      : Object.fromEntries(
          ((activity?.answers as SubmittedAnswer[] | undefined) ?? []).map((item) => [item.question_id, item.answer]),
        ),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});

  const questions = activity?.questions ?? [];
  const question = questions[index];

  if (!activity || !question) {
    return (
      <MainScreen title={t('tab.activities')} onBack={() => router.back()}>
        <Text style={styles.missing}>{t('activity.no.task.for.this.day')}</Text>
      </MainScreen>
    );
  }

  const isLast = index === questions.length - 1;
  const description = index === 0 ? activity.description?.trim() : undefined;

  const change = (value: AnswerValue) => {
    setAnswers({ ...answers, [question.id]: value });
    if (errors[question.id]) {
      setErrors({ ...errors, [question.id]: '' });
    }
  };

  const thresholdError = (item: Question) =>
    t('question.threshold.validation', { minValue: 0, maxValue: item.answers[0]?.threshold ?? '' });

  // A typed number out of range keeps the patient on the question
  const validate = () => {
    if (isNumberAnswerValid(question, answers[question.id])) {
      return true;
    }

    setErrors({ ...errors, [question.id]: thresholdError(question) });

    return false;
  };

  // Focus stays on the buttons: say which question is now shown
  const goTo = (target: number) => {
    setIndex(target);
    progress.value = withTiming(target, { duration: 250 });
    AccessibilityInfo.announceForAccessibility(
      `${target + 1} ${t('common.of_total_number', { number: questions.length })}, ${questions[target].title}`,
    );
  };

  const next = () => validate() && goTo(index + 1);

  // The pager can jump ahead, so moving forward checks the question left, as Continue does
  const jump = (target: number) => {
    if (target === index || (target > index && !isDone && !validate())) {
      return;
    }

    goTo(target);
  };

  const submit = async () => {
    // Questions skipped through the pager were never checked: show the first one out of range
    const invalid = questions.findIndex((item) => !isNumberAnswerValid(item, answers[item.id]));

    if (invalid !== -1) {
      setErrors({ ...errors, [questions[invalid].id]: thresholdError(questions[invalid]) });
      if (invalid !== index) {
        goTo(invalid);
      }

      return;
    }

    const outcome = await dispatch(
      completeQuestionnaire({ id: activity.id as number, answers, timezone: timezone() }),
    ).unwrap();

    if (outcome === 'sent' || outcome === 'queued') {
      router.back();
    }
  };

  return (
    <MainScreen
      footer={
        <View style={styles.buttons}>
          {/* Always shown, so Continue and Submit keep their place from question to question */}
          <Button
            containerStyle={styles.button}
            disabled={index === 0}
            icon={{
              type: 'material',
              name: 'chevron-left',
              color: index === 0 ? theme.colors.grey : theme.colors.primary,
            }}
            title={t('activity.previous')}
            type="outline"
            onPress={() => goTo(index - 1)}
          />
          {isLast ? (
            <Button
              containerStyle={styles.button}
              disabled={isDone || activity.date > formatLocalIsoDate()}
              icon={completionIcon(completion)}
              title={isDone ? completedTitle(t('common.submitted'), completion, t) : t('common.submit')}
              onPress={submit}
            />
          ) : (
            <Button
              iconRight
              containerStyle={styles.button}
              icon={{ type: 'material', name: 'chevron-right', color: theme.colors.white }}
              title={t('activity.continue')}
              onPress={next}
            />
          )}
        </View>
      }
      headerRight={
        <ReadAloudButton
          key={question.id}
          color={theme.colors.white}
          texts={[...(description ? [description] : []), ...questionSpeech(question, answers[question.id], t)]}
        />
      }
      title={activity.title}
      onBack={() => router.back()}
    >
      <Stack space={Spacing.four}>
        <View style={styles.progress}>
          {questions.length > 1 ? (
            <ActivityPager
              done={questions.map((item) => isAnswered(answers[item.id]))}
              doneColor={theme.colors.primary}
              progress={progress}
              style={styles.pager}
              onSelect={jump}
            />
          ) : null}
          <Text style={styles.count}>
            <Text style={styles.countCurrent}>{index + 1}</Text>{' '}
            {t('common.of_total_number', { number: questions.length })}
          </Text>
        </View>
        {!!description && <Text style={styles.description}>{description}</Text>}
        <QuestionInput
          key={question.id}
          disabled={isDone}
          error={errors[question.id] || undefined}
          question={question}
          value={answers[question.id]}
          onChange={change}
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
  progress: {
    alignItems: 'center',
  },
  pager: {
    alignSelf: 'stretch',
    paddingBottom: 0,
    paddingHorizontal: 0,
  },
  count: {
    color: theme.colors.text,
    fontSize: 18,
  },
  countCurrent: {
    color: theme.colors.primary,
    fontSize: 18,
    fontWeight: FontWeight.bold,
  },
  description: {
    color: theme.colors.text,
    fontSize: 16,
    lineHeight: 24,
  },
  buttons: {
    flexDirection: 'row',
    gap: Spacing.three,
  },
  button: {
    flex: 1,
  },
}));
