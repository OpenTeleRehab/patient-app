import { skipToken } from '@reduxjs/toolkit/query/react';
import { Icon, Text, useTheme } from '@rneui/themed';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmptyState } from '@/components/empty-state';
import { HeaderBar } from '@/components/header-bar';
import { FontWeight, Spacing } from '@/constants/theme';
import { usePhcWorkerPatient } from '@/hooks/use-phc-worker-patient';
import { routes } from '@/navigation/routes';
import { useCanSync } from '@/session/use-session';
import { interviewHistoryKey, useGetInterviewHistoryQuery } from '@/store/api/screening-questionnaire-api';
import { useAppSelector } from '@/store/hooks';
import {
  selectInterviewHistoryByKey,
  selectOfflineInterviews,
  selectScreeningQuestionnaires,
} from '@/store/screening-questionnaire-slice';
import { makeStyles } from '@/theme/make-styles';
import { OFFLINE_STATUS } from '@/types/patient';
import type { InterviewAnswerInput } from '@/types/screening-questionnaire';
import { formatDate, fromUtc } from '@/utils/date';
import { parseAnswers, scoreAction, sectionScore } from '@/utils/screening';

type HistoryItem = {
  key: string;
  answers: InterviewAnswerInput[];
  createdAt?: string;
  // Queued, but refused by the server for good (`rejected-create`, with its message): it won't be sent again
  failed?: boolean;
  syncError?: string;
};

export default function InterviewHistoryScreen() {
  const { t } = useTranslation();
  const canSync = useCanSync();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { patientId, questionnaireId } = useLocalSearchParams<{ patientId: string; questionnaireId: string }>();
  const patient = usePhcWorkerPatient(patientId);
  const questionnaire = useAppSelector(selectScreeningQuestionnaires).find(
    (item) => String(item.id) === questionnaireId,
  );
  const serverId = typeof patient?.id === 'number' ? patient.id : undefined;

  useGetInterviewHistoryQuery(
    canSync && serverId !== undefined && questionnaire
      ? { userId: serverId, questionnaireId: questionnaire.id }
      : skipToken,
  );

  const sent =
    useAppSelector(selectInterviewHistoryByKey)[interviewHistoryKey(patient?.id ?? '', Number(questionnaireId))] ?? [];
  const queued = useAppSelector(selectOfflineInterviews).filter(
    (item) => item.userId === patient?.id && String(item.questionnaire_id) === questionnaireId,
  );

  // Newest first: the ones waiting to sync (taken last), then the sent ones by date
  const items: HistoryItem[] = [
    ...queued
      .map((item, index) => ({
        key: `queued-${index}`,
        answers: item.answers,
        failed: item.status === OFFLINE_STATUS.REJECTED_CREATE,
        syncError: item.sync_error,
      }))
      .reverse(),
    ...[...sent]
      .sort((a, b) => fromUtc(b.created_at).getTime() - fromUtc(a.created_at).getTime())
      .map((item) => ({ key: `sent-${item.id}`, answers: parseAnswers(item.answers), createdAt: item.created_at })),
  ];
  const firstSection = questionnaire?.sections[0];

  // Grows with every interview: a list renders only the cards in view, unlike the scrolling page of `MainScreen`
  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ headerShown: false }} />
      <HeaderBar title={t('phc.interview_history_list')} onBack={() => router.back()} />
      <FlatList
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + Spacing.three }]}
        data={questionnaire ? items : []}
        ItemSeparatorComponent={Separator}
        keyExtractor={(item) => item.key}
        ListEmptyComponent={<EmptyState icon="history" title={t('common.no_data')} />}
        ListHeaderComponent={
          <View style={styles.heading}>
            <Text accessibilityRole="header" style={styles.title}>
              {questionnaire?.title}
            </Text>
            {items.length > 0 ? (
              <Text style={styles.subtitle}>{`${t('phc.interview_history_list')} (${items.length})`}</Text>
            ) : null}
          </View>
        }
        renderItem={({ item, index }) => {
          if (!questionnaire) {
            return null;
          }

          const action = firstSection
            ? scoreAction(sectionScore(firstSection, item.answers), firstSection.actions)
            : null;

          return (
            <HistoryCard
              action={action}
              createdAt={item.createdAt}
              failed={item.failed}
              syncError={item.syncError}
              title={questionnaire.title}
              onPress={() => router.push(routes.interviewDetail(patientId, questionnaire.id, item.answers))}
            />
          );
        }}
      />
    </View>
  );
}

function Separator() {
  return <View style={separatorStyle} />;
}

const separatorStyle = { height: 10 };

function HistoryCard({
  title,
  createdAt,
  failed,
  syncError,
  action,
  onPress,
}: {
  title: string;
  createdAt?: string;
  failed?: boolean;
  syncError?: string;
  action: string | null;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const styles = useStyles();
  const { theme } = useTheme();
  const date = createdAt ? fromUtc(createdAt) : undefined;
  const when = date
    ? formatDate(date)
    : failed
      ? [t('common.sync_failed'), syncError && t(syncError)].filter(Boolean).join(': ')
      : t('common.sync_pending');
  const time = date?.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

  return (
    <Pressable
      accessibilityLabel={[title, when, time, action].filter(Boolean).join(', ')}
      accessibilityRole="button"
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      onPress={onPress}
    >
      <View style={[styles.iconTile, !date && (failed ? styles.iconTileFailed : styles.iconTilePending)]}>
        <Icon
          color={date ? theme.colors.primary : failed ? theme.colors.errorAccent : theme.colors.warning}
          name={date ? 'event' : failed ? 'error-outline' : 'cloud-upload'}
          size={22}
          type="material"
        />
      </View>
      <View style={styles.text}>
        <View style={styles.whenRow}>
          <Text style={[styles.when, !date && (failed ? styles.failed : styles.pending)]}>{when}</Text>
          {!!time && <Text style={styles.time}>{time}</Text>}
        </View>
        {!!action && (
          <View style={styles.action}>
            <Text style={styles.actionText}>{action}</Text>
          </View>
        )}
      </View>
      <Icon color={theme.colors.placeholder} name="chevron-right" size={24} type="material" />
    </Pressable>
  );
}

const useStyles = makeStyles((theme) => ({
  screen: {
    backgroundColor: theme.colors.white,
    flex: 1,
  },
  list: {
    flexGrow: 1,
    padding: Spacing.three,
  },
  heading: {
    gap: Spacing.half,
    marginBottom: Spacing.three,
  },
  title: {
    color: theme.colors.text,
    fontSize: 18,
    fontWeight: FontWeight.bold,
  },
  subtitle: {
    color: theme.colors.placeholder,
    fontSize: 14,
  },
  card: {
    alignItems: 'center',
    backgroundColor: theme.colors.white,
    borderColor: theme.colors.inputBackground,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 12,
    padding: Spacing.three,
  },
  pressed: {
    backgroundColor: theme.colors.fieldBackground,
  },
  iconTile: {
    alignItems: 'center',
    backgroundColor: '#E6F1FA',
    borderRadius: 10,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  iconTilePending: {
    backgroundColor: '#FDF0E6',
  },
  iconTileFailed: {
    backgroundColor: '#FDECEC',
  },
  text: {
    flex: 1,
    gap: Spacing.two,
  },
  whenRow: {
    alignItems: 'baseline',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  when: {
    color: theme.colors.text,
    fontSize: 16,
    fontWeight: FontWeight.semibold,
  },
  time: {
    color: theme.colors.placeholder,
    fontSize: 14,
  },
  pending: {
    color: theme.colors.warning,
  },
  // The brand red is under 4.5:1 for text; a darker red reads
  failed: {
    color: '#B3261E',
  },
  // The advice for the score: wraps rather than being cut off
  action: {
    alignSelf: 'flex-start',
    backgroundColor: theme.colors.primary,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: Spacing.one,
  },
  actionText: {
    color: theme.colors.white,
    fontSize: 13,
  },
}));
