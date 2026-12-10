import { Button, Icon, Text, useTheme } from '@rneui/themed';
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
  const { theme } = useTheme();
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
    <MainScreen scrollToTopKey={step} title={t('phc.interview_detail')} onBack={() => router.back()}>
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

        <View style={styles.summary}>
          <View style={styles.summaryHeader}>
            <Icon color={theme.colors.primary} name="summarize" size={20} type="material" />
            <Text accessibilityRole="header" style={styles.summaryTitle}>
              {t('phc.interview_summary_information')}
            </Text>
          </View>
          <Stack space="three" style={styles.summaryBody}>
            <View style={styles.sectionRow}>
              <View style={styles.iconTile}>
                <Icon color={theme.colors.primary} name="fact-check" size={22} type="material" />
              </View>
              <Text style={styles.sectionTitle}>{section.title}</Text>
            </View>
            {!!action && (
              <View style={styles.action}>
                <Icon color={theme.colors.primary} name="tips-and-updates" size={20} type="material" />
                <Text style={styles.actionText}>{action}</Text>
              </View>
            )}
          </Stack>
        </View>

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
  // Above the 16 px questions it groups
  section: {
    color: theme.colors.text,
    fontSize: 18,
    fontWeight: FontWeight.bold,
  },
  summary: {
    backgroundColor: theme.colors.white,
    borderColor: theme.colors.inputBackground,
    borderRadius: 12,
    borderWidth: 1,
    elevation: 1,
    marginTop: Spacing.four,
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { height: 1, width: 0 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
  },
  summaryHeader: {
    alignItems: 'center',
    backgroundColor: '#E6F1FA',
    flexDirection: 'row',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: 12,
  },
  summaryTitle: {
    color: theme.colors.text,
    flexShrink: 1,
    fontSize: 16,
    fontWeight: FontWeight.bold,
  },
  summaryBody: {
    padding: Spacing.three,
  },
  sectionRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
  },
  iconTile: {
    alignItems: 'center',
    backgroundColor: '#E6F1FA',
    borderRadius: 10,
    height: 40,
    justifyContent: 'center',
    width: 40,
  },
  sectionTitle: {
    color: theme.colors.text,
    flex: 1,
    fontSize: 16,
    fontWeight: FontWeight.semibold,
  },
  // Dark text on a light tint rather than white on blue: about 11:1, readable at any size
  action: {
    alignItems: 'flex-start',
    backgroundColor: '#F2F8FD',
    borderLeftColor: theme.colors.primary,
    borderLeftWidth: 4,
    borderRadius: 8,
    flexDirection: 'row',
    gap: Spacing.two,
    padding: 12,
  },
  actionText: {
    color: theme.colors.text,
    flex: 1,
    fontSize: 15,
    lineHeight: 22,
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
