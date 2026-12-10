import { Button, Text } from '@rneui/themed';
import { router, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Keyboard, View } from 'react-native';

import { ScreeningQuestionView } from '@/components/interviews/screening-question';
import { Stack } from '@/components/layout';
import { MainScreen } from '@/components/main-screen';
import { alert, confirm } from '@/confirm';
import { FontWeight } from '@/constants/theme';
import { getErrorMessage, isKeptForRetry } from '@/errors/api-error-message';
import { useLoading } from '@/hooks/use-loading';
import { usePhcWorkerPatient } from '@/hooks/use-phc-worker-patient';
import { routes } from '@/navigation/routes';
import { useCanSync } from '@/session/use-session';
import { useSubmitInterviewMutation } from '@/store/api/screening-questionnaire-api';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { interviewQueuedOffline, selectScreeningQuestionnaires } from '@/store/screening-questionnaire-slice';
import { selectProfile } from '@/store/user-slice';
import { makeStyles } from '@/theme/make-styles';
import type { InterviewAnswerInput } from '@/types/screening-questionnaire';
import {
  emptyAnswer,
  flattenSections,
  hasAnyAnswer,
  isQuestionVisible,
  questionError,
  type ScreeningAnswers,
  withRatingDefaults,
} from '@/utils/screening';

export default function NewInterviewScreen() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const { track } = useLoading();
  const canSync = useCanSync();
  const profile = useAppSelector(selectProfile);
  const styles = useStyles();
  const { patientId, screeningQuestionnaireId } = useLocalSearchParams<{
    patientId: string;
    screeningQuestionnaireId: string;
  }>();
  const patient = usePhcWorkerPatient(patientId);
  const questionnaire = useAppSelector(selectScreeningQuestionnaires).find(
    (item) => String(item.id) === screeningQuestionnaireId,
  );
  const [submitInterview] = useSubmitInterviewMutation();
  const [answers, setAnswers] = useState<ScreeningAnswers>({});
  const [errors, setErrors] = useState<Record<number, string>>({});
  const [step, setStep] = useState(0);
  // Set once submitted, to let the screen go without asking
  const [submitted, setSubmitted] = useState<InterviewAnswerInput[]>();

  const questions = flattenSections(questionnaire?.sections ?? []);
  const resolved = withRatingDefaults(questions, answers);
  const visible = questions.filter((question) => isQuestionVisible(question, resolved));
  const current = visible[Math.min(step, visible.length - 1)];
  const isLast = step >= visible.length - 1;

  // Nothing entered yet, nothing to lose
  usePreventRemove(!submitted && hasAnyAnswer(answers), async ({ repeat }) => {
    Keyboard.dismiss();
    const leave = await confirm({
      title: t('phc.screening_questionnaire.leave_alert_title'),
      message: t('phc.screening_questionnaire.leave_alert_confirm_description'),
      confirmText: t('common.ok'),
      destructive: true,
      cancelText: t('common.cancel'),
    });

    if (leave) {
      repeat();
    }
  });

  useEffect(() => {
    if (submitted && questionnaire) {
      router.replace(routes.interviewDetail(patientId, questionnaire.id, submitted));
    }
  }, [patientId, questionnaire, submitted]);

  if (!questionnaire || !patient) {
    return <MainScreen title={t('phc.interview')} onBack={() => router.back()} />;
  }

  const errorOf = (questionId: number) => {
    const question = visible.find((item) => item.id === questionId);
    const error = question && questionError(question, resolved[question.id] ?? emptyAnswer(question));

    return error ? t(error.key, error.options) : undefined;
  };

  const answer = (value: unknown) => {
    if (!current) {
      return;
    }

    setAnswers((previous) => ({ ...previous, [current.id]: value }));
    setErrors(({ [current.id]: _cleared, ...rest }) => rest);
  };

  const goTo = (index: number) => {
    Keyboard.dismiss();
    setStep(index);
    // Focus stays on the button pressed: say where the screen now is
    const shown = visible[Math.min(index, visible.length - 1)];

    if (shown) {
      AccessibilityInfo.announceForAccessibility(`${progressLabel(index)}: ${shown.question_text}`);
    }
  };

  const progressLabel = (index: number) => `${index + 1} ${t('common.of_total_number', { number: visible.length })}`;

  const next = () => {
    const error = current && errorOf(current.id);

    if (current && error) {
      setErrors((previous) => ({ ...previous, [current.id]: error }));
      return;
    }

    goTo(step + 1);
  };

  const submit = async () => {
    const found = Object.fromEntries(
      visible.map((question) => [question.id, errorOf(question.id)] as const).filter(([, error]) => !!error),
    ) as Record<number, string>;
    const firstInvalid = visible.findIndex((question) => found[question.id]);

    if (firstInvalid >= 0) {
      setErrors(found);
      goTo(firstInvalid);
      return;
    }

    // Every visible question except notes, unanswered ones with their empty value (as before)
    const input: InterviewAnswerInput[] = visible
      .filter((question) => question.question_type !== 'note')
      .map((question) => ({ question_id: question.id, answer: resolved[question.id] ?? emptyAnswer(question) }));

    if (canSync && typeof patient.id === 'number') {
      try {
        const sent = await track(
          submitInterview({ questionnaireId: questionnaire.id, userId: patient.id, answers: input }).unwrap(),
        );

        setSubmitted(sent?.answers ? (JSON.parse(sent.answers) as InterviewAnswerInput[]) : input);
        return;
      } catch (error) {
        // Clinical answers: a sign-out closes this screen, so what may still be accepted goes to the queue
        if (!isKeptForRetry(error)) {
          await alert({ variant: 'error', title: t('phc.interview'), message: getErrorMessage(error) });
          return;
        }
      }
    }

    dispatch(
      interviewQueuedOffline({
        questionnaire_id: questionnaire.id,
        userId: patient.id,
        answers: input,
        owner_id: profile?.id,
      }),
    );

    setSubmitted(input);
  };

  return (
    <MainScreen
      footer={
        <Stack space={10}>
          <View style={styles.buttons}>
            {/* Always shown, so Next and Submit keep their place from question to question */}
            <Button
              containerStyle={styles.button}
              disabled={step === 0}
              title={t('common.previous')}
              type="outline"
              onPress={() => goTo(step - 1)}
            />
            {isLast ? (
              <Button containerStyle={styles.button} title={t('common.submit')} onPress={submit} />
            ) : (
              <Button containerStyle={styles.button} title={t('common.next')} onPress={next} />
            )}
          </View>
          {/* Once something is answered, leaving asks before discarding it (usePreventRemove) */}
          <Button title={t('common.cancel')} type="clear" onPress={() => router.back()} />
        </Stack>
      }
      title={t('phc.interview')}
      onBack={() => router.back()}
    >
      <Stack space="three">
        <Text accessibilityRole="header" style={styles.questionnaire}>
          {questionnaire.title}
        </Text>
        {visible.length > 1 ? (
          <Text accessibilityLabel={progressLabel(step)} style={styles.count}>
            {step + 1}/{visible.length}
          </Text>
        ) : null}
        {current ? (
          <>
            <Text accessibilityRole="header" style={styles.section}>
              {current.section_title}
            </Text>
            <ScreeningQuestionView
              key={current.id}
              error={errors[current.id]}
              question={current}
              value={resolved[current.id] ?? emptyAnswer(current)}
              onChange={answer}
            />
          </>
        ) : null}
      </Stack>
    </MainScreen>
  );
}

const useStyles = makeStyles((theme) => ({
  questionnaire: {
    color: theme.colors.text,
    fontSize: 16,
    fontWeight: FontWeight.bold,
    textAlign: 'center',
  },
  section: {
    color: theme.colors.text,
    fontSize: 18,
    fontWeight: FontWeight.bold,
  },
  count: {
    color: theme.colors.text,
    textAlign: 'center',
  },
  buttons: {
    flexDirection: 'row',
    gap: 10,
  },
  button: {
    flex: 1,
  },
}));
