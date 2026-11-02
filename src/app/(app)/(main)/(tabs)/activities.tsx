import { skipToken } from '@reduxjs/toolkit/query/react';
import { Icon, Text, useTheme } from '@rneui/themed';
import { Tabs } from 'expo-router/js-tabs';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, FlatList, ScrollView, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedReaction, useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { ActivityCard } from '@/components/activities/activity-card';
import { ActivityPager } from '@/components/activities/activity-pager';
import { DayStrip } from '@/components/activities/day-strip';
import { EmptyState } from '@/components/empty-state';
import { alert } from '@/confirm';
import { FontWeight, Spacing } from '@/constants/theme';
import { downloadFailureMessage } from '@/errors/download-error';
import { useLoading } from '@/hooks/use-loading';
import { useCanSync } from '@/session/use-session';
import { selectIsActivityCompleted, selectTreatmentPlan } from '@/store/activity-slice';
import { useGetTreatmentPlanQuery } from '@/store/api/activity-api';
import { formatLocalIsoDate } from '@/store/api/date-params';
import { useAppDispatch, useAppSelector, useAppStore } from '@/store/hooks';
import { selectLanguages } from '@/store/language-slice';
import { downloadTreatmentPlan } from '@/store/patient-data-thunks';
import { selectLanguageId } from '@/store/translation-slice';
import { makeStyles } from '@/theme/make-styles';
import { toast } from '@/toast';
import type { TreatmentActivity } from '@/types/activity';
import { activityEntryId } from '@/utils/treatment-plan';

const CARD_GAP = Spacing.three;

export default function ActivitiesScreen() {
  const { t } = useTranslation();
  const styles = useStyles();
  const { theme } = useTheme();
  const dispatch = useAppDispatch();
  const store = useAppStore();
  const { track } = useLoading();
  const canSync = useCanSync();
  const languageId = useAppSelector(selectLanguageId);
  const locale = useAppSelector(selectLanguages).find((language) => language.id === languageId)?.code;
  const { width } = useWindowDimensions();
  const cardWidth = Math.round(width * 0.75);
  const list = useRef<FlatList<TreatmentActivity>>(null);

  useGetTreatmentPlanQuery(canSync ? languageId : skipToken);

  const plan = useAppSelector(selectTreatmentPlan);
  const [selectedDate, setSelectedDate] = useState(formatLocalIsoDate());
  const [index, setIndex] = useState(0);
  // The card list's scroll position, in cards
  const progress = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    progress.set(event.contentOffset.x / (cardWidth + CARD_GAP));
  });

  const activities = useMemo(
    () => plan?.activities.filter((activity) => activity.date === selectedDate) ?? [],
    [plan, selectedDate],
  );
  const markedDates = useMemo(() => new Set(plan?.activities.map((activity) => activity.date)), [plan]);
  const doneFlags = useAppSelector((state) =>
    activities.map((activity) => selectIsActivityCompleted(state, activity)).join(),
  );

  const done = doneFlags.split(',').map((flag) => flag === 'true');
  const lastPosition = activities.length - 1;

  // The card nearest the centre, for "2 of 5": set only when it changes
  useAnimatedReaction(
    () => Math.min(Math.max(Math.round(progress.get()), 0), Math.max(lastPosition, 0)),
    (position, previous) => {
      if (position !== previous) {
        scheduleOnRN(setIndex, position);
      }
    },
  );

  // Back to the first card whenever the day's cards or what's done changes (a completion, also offline, or a plan
  // reload), as the old app did. The reaction above follows `progress` to set the index.
  useEffect(() => {
    progress.set(0);
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [activities, doneFlags, progress]);

  const selectDate = (date: string) => {
    setSelectedDate(date);
    // At once, so the new day never shows the previous one's position
    setIndex(0);
  };

  const goTo = (target: number) => {
    const next = Math.min(Math.max(target, 0), activities.length - 1);

    setIndex(next);
    list.current?.scrollToIndex({ index: next, animated: true });
    // Focus stays on the arrow: say which card came into view
    AccessibilityInfo.announceForAccessibility(
      `${activities[next].title}, ${next + 1} ${t('common.of_total_number', { number: activities.length })}`,
    );
  };

  const download = async () => {
    if (!plan) {
      return;
    }

    try {
      const { failedFiles, isSaved } = await track(dispatch(downloadTreatmentPlan(plan)).unwrap());

      if (failedFiles > 0) {
        await alert({
          variant: 'error',
          title: t('common.download'),
          message: t('activity.files_not_downloaded', { number: failedFiles }),
        });
      } else if (isSaved) {
        toast.success(t('activity.file_has_been_downloaded_successfully'));
      }
    } catch (error) {
      const message = downloadFailureMessage(error, store.getState(), { action: 'downloadTreatmentPlan' });

      if (message) {
        await alert({ variant: 'error', title: t('common.download'), message });
      }
    }
  };

  return (
    <View style={styles.container}>
      <Tabs.Screen
        options={{
          headerTitle: plan?.name ?? t('tab.activities'),
          headerRight: () => (
            <View style={styles.headerRight}>
              <Icon
                accessibilityLabel={t('common.download')}
                accessibilityRole="button"
                accessibilityState={{ disabled: !plan || !canSync }}
                color={plan && canSync ? theme.colors.white : 'rgba(255, 255, 255, 0.5)'}
                containerStyle={styles.headerButton}
                disabled={!plan || !canSync}
                disabledStyle={styles.transparent}
                name="file-download"
                type="material"
                onPress={download}
              />
            </View>
          ),
        }}
      />

      <DayStrip locale={locale} markedDates={markedDates} selectedDate={selectedDate} onSelect={selectDate} />

      {activities.length ? (
        <ScrollView contentContainerStyle={styles.dayContent} style={styles.day}>
          <View style={styles.progress}>
            <Icon
              accessibilityElementsHidden={index === 0}
              accessibilityLabel={t('common.previous')}
              accessibilityRole="button"
              color={index === 0 ? 'transparent' : theme.colors.text}
              containerStyle={styles.arrow}
              disabled={index === 0}
              disabledStyle={styles.transparent}
              importantForAccessibility={index === 0 ? 'no-hide-descendants' : 'auto'}
              name="chevron-left"
              size={32}
              type="material"
              onPress={() => goTo(index - 1)}
            />
            <View accessible style={styles.count}>
              <Text style={styles.countText}>
                <Text style={styles.countCurrent}>{index + 1}</Text>{' '}
                {t('common.of_total_number', { number: activities.length })} {t('common.tasks_done')}
              </Text>
            </View>
            <Icon
              accessibilityElementsHidden={index === activities.length - 1}
              accessibilityLabel={t('common.next')}
              accessibilityRole="button"
              color={index === activities.length - 1 ? 'transparent' : theme.colors.text}
              containerStyle={styles.arrow}
              disabled={index === activities.length - 1}
              disabledStyle={styles.transparent}
              importantForAccessibility={index === activities.length - 1 ? 'no-hide-descendants' : 'auto'}
              name="chevron-right"
              size={32}
              type="material"
              onPress={() => goTo(index + 1)}
            />
          </View>

          <ActivityPager done={done} progress={progress} onSelect={goTo} />

          <Animated.FlatList
            ref={list}
            horizontal
            contentContainerStyle={[styles.cards, { paddingHorizontal: (width - cardWidth) / 2 }]}
            data={activities}
            decelerationRate="fast"
            getItemLayout={(_data, position) => ({
              length: cardWidth + CARD_GAP,
              offset: (cardWidth + CARD_GAP) * position,
              index: position,
            })}
            ItemSeparatorComponent={Gap}
            keyExtractor={(activity) => `${activity.type}-${activityEntryId(activity)}`}
            renderItem={({ item, index: position }) => (
              <ActivityCard activity={item} number={position + 1} width={cardWidth} />
            )}
            scrollEventThrottle={16}
            showsHorizontalScrollIndicator={false}
            snapToInterval={cardWidth + CARD_GAP}
            onScroll={onScroll}
          />
        </ScrollView>
      ) : (
        <EmptyState icon="event-available" title={t('activity.no.task.for.this.day')} />
      )}
    </View>
  );
}

const Gap = () => <View style={{ width: CARD_GAP }} />;

const useStyles = makeStyles((theme) => ({
  container: {
    backgroundColor: theme.colors.fieldBackground,
    flex: 1,
  },
  headerRight: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  headerButton: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    minWidth: 44,
  },
  arrow: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    minWidth: 44,
  },
  transparent: {
    backgroundColor: 'transparent',
  },
  day: {
    flex: 1,
  },
  dayContent: {
    paddingBottom: Spacing.three,
    paddingTop: Spacing.three,
  },
  progress: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    paddingHorizontal: Spacing.three,
  },
  count: {
    alignItems: 'center',
    flex: 1,
  },
  countText: {
    color: theme.colors.text,
    fontSize: 18,
    textAlign: 'center',
  },
  countCurrent: {
    color: theme.colors.warning,
    fontSize: 22,
    fontWeight: FontWeight.bold,
  },
  cards: {
    paddingBottom: Spacing.four,
  },
}));
