import { Text } from '@rneui/themed';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { EmptyState } from '@/components/empty-state';
import { QuestionnaireCard } from '@/components/interviews/questionnaire-card';
import { Stack } from '@/components/layout';
import { MainScreen } from '@/components/main-screen';
import { FontWeight } from '@/constants/theme';
import { usePhcWorkerPatient } from '@/hooks/use-phc-worker-patient';
import { routes } from '@/navigation/routes';
import { useCanSync } from '@/session/use-session';
import { screeningQuestionnaireApi } from '@/store/api/screening-questionnaire-api';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { selectOfflineInterviews, selectScreeningQuestionnaires } from '@/store/screening-questionnaire-slice';
import { makeStyles } from '@/theme/make-styles';

export default function InterviewListScreen() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const canSync = useCanSync();
  const styles = useStyles();
  const { patientId } = useLocalSearchParams<{ patientId: string }>();
  const patient = usePhcWorkerPatient(patientId);
  const questionnaires = useAppSelector(selectScreeningQuestionnaires);
  const offlineInterviews = useAppSelector(selectOfflineInterviews);

  useFocusEffect(
    useCallback(() => {
      if (canSync) {
        dispatch(
          screeningQuestionnaireApi.endpoints.getScreeningQuestionnaires.initiate(undefined, {
            subscribe: false,
            forceRefetch: true,
          }),
        );
      }
    }, [canSync, dispatch]),
  );

  return (
    <MainScreen title={t('phc.interview_list')} onBack={() => router.back()}>
      <Stack space={15}>
        <Text accessibilityRole="header" style={styles.heading}>
          {t('phc.interview_list')}
        </Text>
        {!questionnaires.length && <EmptyState icon="assignment" title={t('common.no_data')} />}
        {questionnaires.map((questionnaire) => {
          const pendingCount = offlineInterviews.filter(
            (item) => item.questionnaire_id === questionnaire.id && item.userId === patient?.id,
          ).length;

          return (
            <QuestionnaireCard
              key={questionnaire.id}
              hasHistory={pendingCount > 0 || !!patient?.interviewed_questionnaires?.includes(questionnaire.id)}
              pendingCount={pendingCount}
              questionnaire={questionnaire}
              onHistory={() => router.push(routes.interviewHistory(patientId, questionnaire.id))}
              onStart={() => router.push(routes.interviewNew(patientId, questionnaire.id))}
            />
          );
        })}
      </Stack>
    </MainScreen>
  );
}

const useStyles = makeStyles((theme) => ({
  heading: {
    color: theme.colors.text,
    fontSize: 16,
    fontWeight: FontWeight.bold,
  },
}));
