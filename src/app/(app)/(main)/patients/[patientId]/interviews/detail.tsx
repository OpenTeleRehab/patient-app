import { Button, Text } from '@rneui/themed';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, View } from 'react-native';

import { PagerButton } from '@/components/interviews/pager-button';
import { ScreeningQuestionView } from '@/components/interviews/screening-question';
import { Stack } from '@/components/layout';
import { MainScreen } from '@/components/main-screen';
import { FontWeight, Spacing } from '@/constants/theme';
import { useAppSelector } from '@/store/hooks';
import { selectScreeningQuestionnaires } from '@/store/screening-questionnaire-slice';
import { makeStyles } from '@/theme/make-styles';
import { isQuestionVisible, parseAnswers, scoreAction, sectionScore, toAnswerMap } from '@/utils/screening';

// `answers`: the interview's answers as JSON, from the history or the interview just taken
export default function InterviewDetailScreen() {
  const { t } = useTranslation();
  const styles = useStyles();
  const { questionnaireId, answers: answersParam } = useLocalSearchParams<{
    questionnaireId: string;
    answers: string;
  }>();
  const questionnaire = useAppSelector(selectScreeningQuestionnaires).find(
    (item) => String(item.id) === questionnaireId,
  );
  const [step, setStep] = useState(0);
  const answers = parseAnswers(answersParam ?? '[]');
  const answerMap = toAnswerMap(answers);
  const sections = questionnaire?.sections ?? [];
  const section = sections[step];

  if (!questionnaire || !section) {
    return <MainScreen title={t('phc.interview_detail')} onBack={() => router.back()} />;
  }

  const action = scoreAction(sectionScore(section, answers), section.actions);
  const progressLabel = (index: number) => `${index + 1} ${t('common.of_total_number', { number: sections.length })}`;
  const goTo = (index: number) => {
    setStep(index);
    // Focus stays on the button pressed: say which section is now shown
    AccessibilityInfo.announceForAccessibility(`${progressLabel(index)}: ${sections[index]?.title ?? ''}`);
  };

  return (
    <MainScreen title={t('phc.interview_detail')} onBack={() => router.back()}>
      <Stack space="three">
        <Text accessibilityRole="header" style={styles.questionnaire}>
          {questionnaire.title}
        </Text>
        <Text accessibilityRole="header" style={styles.section}>
          {section.title}
        </Text>
        {section.questions
          .filter((question) => isQuestionVisible(question, answerMap))
          .map((question) => (
            <ScreeningQuestionView key={question.id} disabled question={question} value={answerMap[question.id]} />
          ))}

        <Stack space={10} style={styles.summary}>
          <Text accessibilityRole="header" style={styles.summaryTitle}>
            {t('phc.interview_summary_information')}
          </Text>
          <View style={styles.sectionCard}>
            <Text style={styles.sectionCardText}>{section.title}</Text>
          </View>
          {!!action && (
            <View style={styles.action}>
              <Text style={styles.actionText}>{action}</Text>
            </View>
          )}
        </Stack>

        {sections.length > 1 && (
          <View style={styles.pager}>
            <PagerButton
              disabled={step === 0}
              icon="angle-left"
              label={t('common.previous')}
              onPress={() => goTo(step - 1)}
            />
            <Text accessibilityLabel={progressLabel(step)} style={styles.count}>
              {step + 1}/{sections.length}
            </Text>
            <PagerButton
              disabled={step === sections.length - 1}
              icon="angle-right"
              label={t('common.next')}
              onPress={() => goTo(step + 1)}
            />
          </View>
        )}

        <Button title={t('common.cancel')} type="outline" onPress={() => router.back()} />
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
    fontWeight: FontWeight.bold,
  },
  summary: {
    marginTop: Spacing.four,
  },
  summaryTitle: {
    color: theme.colors.text,
    fontWeight: FontWeight.bold,
    textAlign: 'center',
  },
  sectionCard: {
    backgroundColor: '#E6F1FA',
    borderRadius: 10,
    padding: Spacing.two,
  },
  sectionCardText: {
    color: theme.colors.text,
  },
  action: {
    backgroundColor: theme.colors.primary,
    borderRadius: 15,
    paddingHorizontal: 10,
    paddingVertical: Spacing.three,
  },
  actionText: {
    color: theme.colors.white,
  },
  pager: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  count: {
    color: theme.colors.text,
  },
}));
