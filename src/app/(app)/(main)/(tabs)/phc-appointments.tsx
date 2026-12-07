import { skipToken } from '@reduxjs/toolkit/query/react';
import { Button, Icon, Text, useTheme } from '@rneui/themed';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useEffectEvent, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, RefreshControl, SectionList, View } from 'react-native';

import { CreateBar } from '@/components/create-bar';
import { DayFilter } from '@/components/day-filter';
import { EmptyState } from '@/components/empty-state';
import { PhcAppointmentCard } from '@/components/phc-appointment-card';
import { TabSwitcher } from '@/components/tab-switcher';
import { FontWeight, Spacing } from '@/constants/theme';
import { getApiErrorMessage } from '@/errors/api-error-message';
import { useScrollToSectionItem } from '@/hooks/use-scroll-to-section-item';
import { routes } from '@/navigation/routes';
import { useCanSync } from '@/session/use-session';
import { formatUtcDate, formatUtcDateTime } from '@/store/api/date-params';
import {
  useGetPatientAppointmentsQuery,
  useGetWorkerAppointmentsQuery,
  useMarkPatientAppointmentsReadMutation,
  useMarkWorkerAppointmentsReadMutation,
} from '@/store/api/phc-appointment-api';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { selectLanguages } from '@/store/language-slice';
import {
  phcAppointmentFiltersChanged,
  phcAppointmentTargetCleared,
  selectPhcAppointmentFilters,
  selectPhcAppointmentTarget,
} from '@/store/phc-appointment-slice';
import { selectLanguageId } from '@/store/translation-slice';
import { makeStyles } from '@/theme/make-styles';
import { toast } from '@/toast';
import { fromUtc } from '@/utils/date';
import { type PhcAppointmentItem, sortByStart } from '@/utils/phc-appointment';

type Tab = 'appointments' | 'requests';

type Section = { title: string; data: PhcAppointmentItem[] };

const itemKey = (item: PhcAppointmentItem) => `${item.kind}-${item.appointment.id}`;

export default function PhcAppointmentsScreen() {
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const canSync = useCanSync();
  const filters = useAppSelector(selectPhcAppointmentFilters);
  const languageId = useAppSelector(selectLanguageId);
  const styles = useStyles();
  const { theme } = useTheme();
  const locale = useAppSelector(selectLanguages).find((language) => language.id === languageId)?.code;
  const target = useAppSelector(selectPhcAppointmentTarget);
  const [tab, setTab] = useState<Tab>('appointments');
  // The target the lists were checked for, once, so answering it or choosing the other tab doesn't switch again. Null
  // at first, as a notification may set the target before this tab is first shown.
  const [shownTarget, setShownTarget] = useState<typeof target>(null);
  // The target screen readers were taken to, once
  const [focusedTarget, setFocusedTarget] = useState<typeof target>(null);
  // The target neither list has (over, or removed since), said once
  const [missingTarget, setMissingTarget] = useState<typeof target>(null);
  const [isRefreshing, setRefreshing] = useState(false);
  const withPatients = useGetPatientAppointmentsQuery(canSync ? filters : skipToken);
  const withWorkers = useGetWorkerAppointmentsQuery(canSync ? filters : skipToken);
  const [markPatientsRead] = useMarkPatientAppointmentsReadMutation();
  const [markWorkersRead] = useMarkWorkerAppointmentsReadMutation();

  // Shown here, so no longer new for the server (clears the tab badge)
  const patientUnread = withPatients.data?.unreadAppointments;
  const workerUnread = withWorkers.data?.unreadAppointments;

  useEffect(() => {
    if (patientUnread?.length) {
      markPatientsRead(patientUnread.map((appointment) => appointment.id));
    }
  }, [patientUnread, markPatientsRead]);

  useEffect(() => {
    if (workerUnread?.length) {
      markWorkersRead(workerUnread.map((appointment) => appointment.id));
    }
  }, [workerUnread, markWorkersRead]);

  const lists = useMemo(() => {
    const merge = (group: 'approves' | 'newAppointments') =>
      [
        ...(withPatients.data?.[group] ?? []).map((appointment) => ({ kind: 'patient' as const, appointment })),
        ...(withWorkers.data?.[group] ?? []).map((appointment) => ({ kind: 'worker' as const, appointment })),
      ].sort(sortByStart);

    return { appointments: merge('approves'), requests: merge('newAppointments') };
  }, [withPatients.data, withWorkers.data]);

  const sections = useMemo(() => {
    const byMonth = new Map<string, Section>();

    for (const item of lists[tab]) {
      const start = fromUtc(item.appointment.start_date);
      const key = `${start.getFullYear()}-${start.getMonth()}`;

      if (!byMonth.has(key)) {
        byMonth.set(key, { title: start.toLocaleDateString(locale, { month: 'long', year: 'numeric' }), data: [] });
      }

      byMonth.get(key)?.data.push(item);
    }

    return [...byMonth.values()];
  }, [lists, tab, locale]);

  const isLoading = withPatients.isLoading || withWorkers.isLoading;
  const isFetching = withPatients.isFetching || withWorkers.isFetching;

  const isTarget = (item: PhcAppointmentItem) => item.kind === target?.kind && item.appointment.id === target.id;

  // Only from lists requested since the tap: an older copy may have it in the other list
  const isAfterTap = (query: { isFetching: boolean; startedTimeStamp?: number }) =>
    !!target && !query.isFetching && (query.startedTimeStamp ?? 0) >= target.at;

  if (target !== shownTarget && (!target || (isAfterTap(withPatients) && isAfterTap(withWorkers)))) {
    const targetTab = lists.requests.some(isTarget)
      ? 'requests'
      : lists.appointments.some(isTarget)
        ? 'appointments'
        : undefined;

    setShownTarget(target);

    if (targetTab) {
      setTab(targetTab);
    } else if (target) {
      setMissingTarget(target);
    }
  }

  const sayMissing = useEffectEvent(() => toast.info(t('phc.appointment.no_appointment')));

  useEffect(() => {
    if (missingTarget) {
      sayMissing();
    }
  }, [missingTarget]);

  const isTargetShown = !!target && target === shownTarget;
  const targetSection = isTargetShown ? sections.findIndex((section) => section.data.some(isTarget)) : -1;
  const { list, onScrollToIndexFailed } = useScrollToSectionItem<PhcAppointmentItem, Section>(
    targetSection >= 0
      ? { key: target, sectionIndex: targetSection, itemIndex: sections[targetSection].data.findIndex(isTarget) }
      : undefined,
  );

  useFocusEffect(
    useCallback(
      () => () => {
        dispatch(phcAppointmentTargetCleared());
      },
      [dispatch],
    ),
  );

  // Either list missing would leave appointments out without a word, so a failure of one is shown too
  const error = withPatients.error ?? withWorkers.error;
  const errorMessage = error && 'kind' in error ? getApiErrorMessage(error) : error ? t('error.message.generic') : '';
  const requestCount = lists.requests.length;

  // The pull spinner is for a pull only: reloads after accepting or cancelling already show the loading overlay
  const reload = async () => {
    if (!canSync) {
      return;
    }

    setRefreshing(true);

    try {
      await Promise.all([withPatients.refetch(), withWorkers.refetch()]);
    } finally {
      setRefreshing(false);
    }
  };

  // Without the pull spinner: with nothing listed, the empty state turns into its own spinner (a first load again);
  // with an older copy listed, the notice's Retry shows it
  const retry = () => {
    if (canSync) {
      withPatients.refetch();
      withWorkers.refetch();
    }
  };

  const selectDay = (day: Date | undefined) => {
    if (!day) {
      dispatch(phcAppointmentFiltersChanged({}));
      return;
    }

    const from = new Date(day);

    from.setHours(0, 0, 0, 0);
    const to = new Date(day);

    to.setHours(23, 59, 59, 0);
    dispatch(
      phcAppointmentFiltersChanged({
        date: formatUtcDate(),
        now: formatUtcDateTime(),
        selected_from_date: formatUtcDateTime(from),
        selected_to_date: formatUtcDateTime(to),
      }),
    );
  };

  const retryButton = (
    <Button
      icon={{ type: 'material', name: 'refresh', color: theme.colors.primary, size: 20 }}
      title={t('common.retry')}
      type="outline"
      onPress={retry}
    />
  );

  const emptyState = !canSync ? (
    <EmptyState icon="cloud-off" title={t('common.offline')} />
  ) : isLoading ? (
    <View style={styles.loading}>
      <ActivityIndicator accessibilityLabel={t('common.loading')} color={theme.colors.primary} size="large" />
    </View>
  ) : errorMessage ? (
    <EmptyState icon="error-outline" title={errorMessage}>
      {retryButton}
    </EmptyState>
  ) : (
    <EmptyState icon="event-note" title={t('phc.appointment.no_appointment')} />
  );

  return (
    <View style={styles.container}>
      <CreateBar
        disabled={!canSync}
        divider={false}
        title={t('phc.appointment.create')}
        onPress={() => router.push(routes.phcAppointmentNew)}
      />
      {/* Pinned, so the other list is always one tap away */}
      <TabSwitcher
        options={[
          { value: 'appointments', label: t('phc.appointment.appointments'), icon: 'event-available' },
          {
            value: 'requests',
            label: t('phc.appointment.requests'),
            icon: 'pending-actions',
            count: requestCount,
          },
        ]}
        value={tab}
        onChange={setTab}
      />
      {/* Pinned too: it narrows both tabs, so what's set stays in view */}
      <View style={styles.filter}>
        <DayFilter
          locale={locale}
          selected={filters.selected_from_date ? fromUtc(filters.selected_from_date) : undefined}
          onChange={selectDay}
        />
      </View>
      <SectionList
        // A new list per tab, so the other one opens at its top rather than where this one was scrolled to
        key={tab}
        ref={list}
        contentContainerStyle={styles.content}
        keyExtractor={itemKey}
        ListEmptyComponent={emptyState}
        ListHeaderComponent={
          // An older copy is still listed: say it may be out of date, rather than replacing it
          canSync && sections.length > 0 && !!errorMessage ? (
            <View accessibilityLiveRegion="polite" style={styles.notice}>
              <Icon color={theme.colors.errorAccent} name="error-outline" size={20} type="material" />
              <Text style={styles.noticeText}>{errorMessage}</Text>
              <Button loading={isFetching} size="sm" title={t('common.retry')} type="clear" onPress={retry} />
            </View>
          ) : undefined
        }
        refreshControl={<RefreshControl enabled={canSync} refreshing={isRefreshing} onRefresh={reload} />}
        renderItem={({ item }) => (
          <View style={styles.item}>
            <PhcAppointmentCard
              highlighted={targetSection >= 0 && isTarget(item)}
              item={item}
              shouldFocus={targetSection >= 0 && isTarget(item) && focusedTarget !== target}
              onFocused={() => setFocusedTarget(target)}
            />
          </View>
        )}
        renderSectionHeader={({ section }) => (
          <Text accessibilityRole="header" style={styles.month}>
            {section.title}
          </Text>
        )}
        sections={sections}
        stickySectionHeadersEnabled={false}
        onScrollToIndexFailed={onScrollToIndexFailed}
      />
    </View>
  );
}

const useStyles = makeStyles((theme) => ({
  container: {
    backgroundColor: theme.colors.fieldBackground,
    flex: 1,
  },
  content: {
    flexGrow: 1,
    padding: Spacing.three,
    // The filter above already leaves Spacing.two + Spacing.one under it
    paddingTop: Spacing.one,
  },
  filter: {
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.two + Spacing.one,
    paddingTop: Spacing.two + Spacing.one,
  },
  loading: {
    alignItems: 'center',
    flexGrow: 1,
    justifyContent: 'center',
    paddingVertical: Spacing.five,
  },
  notice: {
    alignItems: 'center',
    marginBottom: Spacing.one,
    backgroundColor: theme.colors.white,
    borderColor: theme.colors.errorAccent,
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: 'row',
    gap: Spacing.two,
    paddingLeft: Spacing.two,
  },
  noticeText: {
    color: theme.colors.error,
    flex: 1,
    paddingVertical: Spacing.two,
  },
  month: {
    color: theme.colors.text,
    fontSize: 16,
    fontWeight: FontWeight.bold,
    marginBottom: Spacing.two,
    marginTop: Spacing.two,
  },
  item: {
    marginBottom: Spacing.three,
  },
}));
