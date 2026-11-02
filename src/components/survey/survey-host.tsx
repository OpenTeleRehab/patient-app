import AsyncStorage from '@react-native-async-storage/async-storage';
import { skipToken } from '@reduxjs/toolkit/query/react';
import { Button, Text, useTheme } from '@rneui/themed';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AccessibilityInfo,
  Modal,
  Platform,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  type AnswerValue,
  isAnswered,
  isNumberAnswerValid,
  QuestionInput,
} from '@/components/activities/question-input';
import { alert } from '@/confirm';
import { FontWeight, Spacing } from '@/constants/theme';
import { getErrorMessage } from '@/errors/api-error-message';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';
import { useCanSync, useSession } from '@/session/use-session';
import { persistor } from '@/store';
import { selectTreatmentPlan } from '@/store/activity-slice';
import { useGetPublishedSurveysQuery, useSkipSurveyMutation, useSubmitSurveyMutation } from '@/store/api/survey-api';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { selectLanguages } from '@/store/language-slice';
import { selectPhone } from '@/store/phone-slice';
import {
  selectSurveyLegacyOwnerId,
  selectSurveysAnswered,
  selectSurveysLastShownAt,
  surveyAnswered,
  surveyShown,
} from '@/store/survey-slice';
import { selectProfile } from '@/store/user-slice';
import { makeStyles } from '@/theme/make-styles';
import type { TreatmentPlan } from '@/types/activity';
import type { PublishedSurveysArgs, Survey, SurveyPhase, SurveyQuestion } from '@/types/survey';
import type { Profile } from '@/types/user';
import {
  hasMandatoryQuestion,
  isSurveyDue,
  latestShownAt,
  nextSurvey,
  savedShownAt,
  surveyKey,
  surveyPhase,
} from '@/utils/survey';

// Saved here, else, for the account signed in when the previous app was updated, where that app kept it (by survey
// id, so for whichever phase, as `savedShownAt`)
async function localShownAt(
  survey: Survey,
  saved: Record<string, string>,
  readsLegacy: boolean,
  plan: TreatmentPlan | null,
) {
  const shownAt = savedShownAt(survey, saved, plan?.id, surveyPhase(plan));

  if (shownAt || !readsLegacy) {
    return shownAt;
  }

  return AsyncStorage.getItem(`lastSurveyShownDate_${survey.id}`).catch(() => null);
}

async function isDue(survey: Survey, plan: TreatmentPlan | null, saved: Record<string, string>, readsLegacy: boolean) {
  const now = new Date();

  if (!isSurveyDue(survey, plan, undefined, now)) {
    return false;
  }

  const shownAt = latestShownAt(await localShownAt(survey, saved, readsLegacy, plan), survey.skipped_at);

  return isSurveyDue(survey, plan, shownAt, now);
}

// The plan and phase it was shown for, which its answer is sent for: the plan can reload with a new id, or reach its
// end date, while the survey is open
type OpenSurvey = { survey: Survey; planId?: number; phase: SurveyPhase | '' };

// Keyed by account: what was answered or skipped this session, and the survey open, belong to the account
// they were for, not to the next one signed in on a shared phone
export function SurveyHost() {
  const profile = useAppSelector(selectProfile);

  return profile ? <AccountSurveys key={profile.id} profile={profile} /> : null;
}

// Only the first survey in the list is considered: if it isn't due, none shows
function AccountSurveys({ profile }: { profile: Profile }) {
  const dispatch = useAppDispatch();
  const canSync = useCanSync();
  const { isPatient, isHealthWorker } = useSession();
  const plan = useAppSelector(selectTreatmentPlan);
  const { organization } = useAppSelector(selectPhone);
  const languages = useAppSelector(selectLanguages);
  const lastShown = useAppSelector((state) => selectSurveysLastShownAt(state, profile.id));
  const answered = useAppSelector((state) => selectSurveysAnswered(state, profile.id));
  const readsLegacy = useAppSelector(selectSurveyLegacyOwnerId) === profile.id;
  const [doneIds, setDoneIds] = useState<number[]>([]);
  const [current, setCurrent] = useState<OpenSurvey | null>(null);

  const phase = surveyPhase(plan);
  const lang = profile.language_id ?? languages[0]?.id ?? '';
  const args: PublishedSurveysArgs = isHealthWorker
    ? { lang }
    : {
        lang,
        organization,
        location: profile.location,
        gender: profile.gender,
        treatment_plan_id: plan?.id,
        survey_phase: phase,
      };
  // `currentData`, not `data`: once the plan loads (after a reinstall it isn't saved yet), `data` still holds the list
  // fetched without it, where the server counts no start / end survey as answered, so an answered one would open
  const { currentData: surveys } = useGetPublishedSurveysQuery(
    canSync && (isPatient || isHealthWorker) ? args : skipToken,
  );

  useEffect(() => {
    const survey = nextSurvey(
      surveys,
      (item) => doneIds.includes(item.id) || answered.includes(surveyKey(item, plan?.id, phase)),
    );

    if (current || !survey) {
      return;
    }

    let isCancelled = false;

    (async () => {
      if ((await isDue(survey, plan, lastShown, readsLegacy)) && !isCancelled) {
        dispatch(surveyShown({ userId: profile.id, key: surveyKey(survey, plan?.id, phase) }));
        // Written at once: closing the app while the survey is open would otherwise lose the time and ask again on
        // the next start
        persistor.flush().catch(() => undefined);
        setCurrent({ survey, planId: plan?.id, phase });
      }
    })();

    return () => {
      isCancelled = true;
    };
    // lastShown changes when one is shown: not a reason to look again
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [answered, current, dispatch, doneIds, phase, plan, profile.id, readsLegacy, surveys]);

  if (!current) {
    return null;
  }

  return (
    <SurveyDialog
      key={current.survey.id}
      phase={current.phase}
      planId={current.planId}
      survey={current.survey}
      userId={profile.id}
      onDone={(outcome) => {
        // Skipped ones come back after their frequency, as before: only an answer is final
        if (outcome === 'answered') {
          dispatch(
            surveyAnswered({ userId: profile.id, key: surveyKey(current.survey, current.planId, current.phase) }),
          );

          persistor.flush().catch(() => undefined);
        }

        setDoneIds((ids) => [...ids, current.survey.id]);
        setCurrent(null);
      }}
    />
  );
}

type SurveyDialogProps = {
  survey: Survey;
  userId: number;
  planId?: number;
  phase: SurveyPhase | '';
  onDone: (outcome: 'answered' | 'skipped') => void;
};

function SurveyDialog({ survey, userId, planId, phase, onDone }: SurveyDialogProps) {
  const { t } = useTranslation();
  const styles = useStyles();
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const keyboardHeight = useKeyboardHeight();
  // The modal's window is edge to edge, so it doesn't shrink for the keyboard; Android reports the height without the
  // navigation bar under it
  const keyboardOverlap = keyboardHeight ? keyboardHeight + (Platform.OS === 'android' ? insets.bottom : 0) : 0;
  const scroll = useRef<ScrollViewInstance>(null);
  const [submitSurvey, { isLoading: isSubmitting }] = useSubmitSurveyMutation();
  const [skipSurvey, { isLoading: isSkipping }] = useSkipSurveyMutation();
  // `isLoading` only changes on the next render: a second tap in the same frame, or Submit while Skip is sending,
  // would send this survey twice (submit then skip leaves the server's record skipped with the answers kept)
  const isSendingRef = useRef(false);
  const isSending = isSubmitting || isSkipping;
  const questions = survey.questionnaire?.questions ?? [];
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, AnswerValue>>({});
  const [errors, setErrors] = useState<Record<number, string>>({});
  const question = questions[index];
  const isLast = index === questions.length - 1;
  const canSkip = !hasMandatoryQuestion(survey);

  // The only text field is the question's answer, at the end of the card: once the card has shrunk above the
  // keyboard, scroll to it
  useEffect(() => {
    if (!keyboardOverlap) {
      return;
    }

    const timer = setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 100);

    return () => clearTimeout(timer);
  }, [keyboardOverlap]);

  const errorOf = (item: SurveyQuestion): string | undefined => {
    if (item.mandatory && !isAnswered(answers[item.id])) {
      return t('survey.answer.required');
    }

    if (!isNumberAnswerValid(item, answers[item.id])) {
      return t('survey.number.validation', { minValue: 0, maxValue: item.answers[0]?.threshold ?? '' });
    }

    return undefined;
  };

  const answer = (value: AnswerValue) => {
    setAnswers((current) => ({ ...current, [question.id]: value }));
    setErrors(({ [question.id]: _cleared, ...rest }) => rest);
  };

  const isChoiceQuestion = (item: SurveyQuestion) => item.type === 'multiple' || item.type === 'checkbox';

  // Focus stays on the buttons: say which question is now shown
  const goTo = (target: number) => {
    setIndex(target);
    AccessibilityInfo.announceForAccessibility(`${target + 1} / ${questions.length}, ${questions[target].title}`);
  };

  // A text field announces its own error; a choice question's error is a plain text
  const announceError = (item: SurveyQuestion, error: string) => {
    if (isChoiceQuestion(item)) {
      AccessibilityInfo.announceForAccessibility(error);
    }
  };

  const next = () => {
    const error = errorOf(question);

    if (error) {
      setErrors((current) => ({ ...current, [question.id]: error }));
      announceError(question, error);
      return;
    }

    goTo(index + 1);
  };

  const send = async (request: () => Promise<unknown>, outcome: 'answered' | 'skipped') => {
    if (isSendingRef.current) {
      return;
    }

    isSendingRef.current = true;

    try {
      await request();
      onDone(outcome);
    } catch (error) {
      await alert({ variant: 'error', title: survey.questionnaire?.title ?? '', message: getErrorMessage(error) });
    } finally {
      isSendingRef.current = false;
    }
  };

  const submit = async () => {
    if (isSendingRef.current) {
      return;
    }

    const found = Object.fromEntries(
      questions.map((item) => [item.id, errorOf(item)] as const).filter(([, error]) => !!error),
    ) as Record<number, string>;

    if (Object.keys(found).length) {
      setErrors(found);
      const first = Math.max(
        0,
        questions.findIndex((item) => found[item.id]),
      );

      setIndex(first);
      announceError(questions[first], found[questions[first].id]);
      return;
    }

    // Sending again after an error is safe even if the server saved the first one and only its reply was lost: it
    // keeps one answer per user and survey (per plan and phase for a start / end survey) and overwrites it
    await send(
      () =>
        submitSurvey({
          survey_id: survey.id,
          user_id: userId,
          treatment_plan_id: planId,
          survey_phase: phase,
          answers: JSON.stringify(
            Object.entries(answers).map(([questionId, value]) => ({ question_id: Number(questionId), answer: value })),
          ),
        }).unwrap(),
      'answered',
    );
  };

  const skip = () =>
    send(
      () =>
        skipSurvey({
          survey_id: survey.id,
          user_id: userId,
          treatment_plan_id: planId,
          survey_phase: phase,
        }).unwrap(),
      'skipped',
    );

  if (!question) {
    return null;
  }

  const isChoice = isChoiceQuestion(question);

  return (
    // Not dismissible: answered, or skipped when that's allowed
    <Modal transparent visible animationType="fade" onRequestClose={() => undefined}>
      <View
        style={[
          styles.backdrop,
          { paddingTop: insets.top + Spacing.three, paddingBottom: (keyboardOverlap || insets.bottom) + Spacing.three },
        ]}
      >
        <View accessibilityViewIsModal style={styles.card}>
          <ScrollView
            ref={scroll}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            // A multiline answer grows as it's typed: keep its last line above the keyboard
            onContentSizeChange={() => {
              if (keyboardOverlap) {
                scroll.current?.scrollToEnd({ animated: false });
              }
            }}
          >
            <Text accessibilityRole="header" style={styles.title}>
              {survey.questionnaire?.title}
            </Text>
            {!!survey.questionnaire?.description && (
              <Text style={styles.description}>{survey.questionnaire.description}</Text>
            )}
            <View style={styles.divider} />
            {!canSkip && (
              <Text style={styles.legend}>
                <Text style={styles.error}>*</Text> {t('common.required')}
              </Text>
            )}
            <Text style={styles.progress}>{`${index + 1} / ${questions.length}`}</Text>
            <QuestionInput
              error={errors[question.id]}
              question={question}
              required={!!question.mandatory}
              value={answers[question.id]}
              onChange={answer}
            />
            {/* Choice questions don't show errors themselves */}
            {isChoice && !!errors[question.id] ? (
              <Text accessibilityRole="alert" style={styles.error}>
                {errors[question.id]}
              </Text>
            ) : null}
          </ScrollView>
          <View style={styles.footer}>
            <View style={styles.navigation}>
              {/* Always shown, so Next and Submit keep their place from question to question */}
              <Button
                buttonStyle={styles.button}
                containerStyle={styles.buttonContainer}
                disabled={index === 0 || isSending}
                icon={{
                  type: 'material',
                  name: 'chevron-left',
                  color: index === 0 || isSending ? theme.colors.grey : theme.colors.primary,
                }}
                title={t('common.previous')}
                titleProps={titleProps}
                titleStyle={styles.buttonTitle}
                type="outline"
                onPress={() => goTo(index - 1)}
              />
              {isLast ? (
                <Button
                  iconRight
                  buttonStyle={[styles.button, styles.solid]}
                  containerStyle={styles.buttonContainer}
                  disabled={isSending}
                  icon={{ type: 'material', name: 'check', color: theme.colors.white }}
                  loading={isSubmitting}
                  title={t('common.submit')}
                  titleProps={titleProps}
                  titleStyle={styles.buttonTitle}
                  onPress={submit}
                />
              ) : (
                <Button
                  iconRight
                  buttonStyle={[styles.button, styles.solid]}
                  containerStyle={styles.buttonContainer}
                  disabled={isSending}
                  icon={{ type: 'material', name: 'chevron-right', color: theme.colors.white }}
                  title={t('common.next')}
                  titleProps={titleProps}
                  titleStyle={styles.buttonTitle}
                  onPress={next}
                />
              )}
            </View>
            {/* Leaves the survey rather than moving through it: apart from the arrows, and quieter */}
            {canSkip ? (
              <Button
                disabled={isSending}
                loading={isSkipping}
                loadingProps={{ color: theme.colors.textSecondary }}
                title={t('common.skip')}
                titleStyle={styles.skipTitle}
                type="clear"
                onPress={skip}
              />
            ) : null}
          </View>
        </View>
      </View>
    </Modal>
  );
}

// The two buttons share the card's width: long translations and large system text wrap onto a second line instead of
// being cut off
const titleProps = { maxFontSizeMultiplier: 1.4, numberOfLines: 2 } as const;

const useStyles = makeStyles((theme) => ({
  backdrop: {
    backgroundColor: 'rgba(0,0,0,0.5)',
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.three,
  },
  card: {
    backgroundColor: theme.colors.white,
    borderRadius: 12,
    maxHeight: '100%',
    overflow: 'hidden',
  },
  content: {
    gap: Spacing.two,
    padding: Spacing.three,
  },
  title: {
    color: theme.colors.text,
    fontSize: 20,
    fontWeight: FontWeight.bold,
  },
  description: {
    color: theme.colors.text,
    fontSize: 15,
  },
  divider: {
    backgroundColor: theme.colors.inputBackground,
    height: 1,
    marginVertical: Spacing.two,
  },
  legend: {
    color: theme.colors.text,
    fontSize: 13,
  },
  progress: {
    color: theme.colors.textSecondary,
    fontSize: 13,
  },
  error: {
    color: theme.colors.error,
  },
  footer: {
    borderTopColor: theme.colors.inputBackground,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: Spacing.one,
    paddingBottom: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
  },
  navigation: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  buttonContainer: {
    flex: 1,
  },
  // Replaces the theme's buttonStyle rather than merging with it, so its radius and height are repeated here; the
  // theme's 30 px side padding left the titles too little room in the card
  button: {
    borderRadius: 8,
    borderWidth: 2,
    minHeight: 48,
    paddingHorizontal: Spacing.two,
  },
  // The fill shows through, so Next / Submit is as tall as the outlined Previous beside it
  solid: {
    borderColor: 'transparent',
  },
  buttonTitle: {
    flexShrink: 1,
    fontWeight: FontWeight.semibold,
    textAlign: 'center',
  },
  skipTitle: {
    color: theme.colors.textSecondary,
    fontSize: 15,
    fontWeight: FontWeight.medium,
  },
}));
