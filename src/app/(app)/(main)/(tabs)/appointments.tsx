import { skipToken } from '@reduxjs/toolkit/query/react';
import { Button, Text, useTheme } from '@rneui/themed';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, SectionList, View } from 'react-native';

import { AppointmentCard } from '@/components/appointment-card';
import { CreateBar } from '@/components/create-bar';
import { EmptyState } from '@/components/empty-state';
import { FontWeight, Spacing } from '@/constants/theme';
import { routes } from '@/navigation/routes';
import { useCanSync } from '@/session/use-session';
import { appointmentApi, useGetAppointmentsQuery } from '@/store/api/appointment-api';
import { selectUpcomingAppointments } from '@/store/appointment-slice';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { selectLanguages } from '@/store/language-slice';
import { selectLanguageId } from '@/store/translation-slice';
import { makeStyles } from '@/theme/make-styles';
import type { Appointment } from '@/types/appointment';
import { fromUtc } from '@/utils/date';

export default function AppointmentsScreen() {
  const styles = useStyles();
  const { theme } = useTheme();
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const canSync = useCanSync();
  const languageId = useAppSelector(selectLanguageId);
  const locale = useAppSelector(selectLanguages).find((language) => language.id === languageId)?.code;
  // The page asked for; all pages merge into one list, and the next is always computed from what's loaded
  const [page, setPage] = useState(1);
  const { data, isFetching } = useGetAppointmentsQuery(canSync ? { page } : skipToken);
  const saved = useAppSelector(selectUpcomingAppointments);
  const appointments = data?.appointments ?? saved;
  const info = data?.info;
  const hasMore = !!info && info.current_page < info.last_page;
  const remaining = info ? info.total_count - appointments.length : 0;

  const sections = useMemo(() => {
    const byMonth = new Map<string, { title: string; data: Appointment[] }>();

    for (const appointment of appointments) {
      const start = fromUtc(appointment.start_date);
      const key = `${start.getFullYear()}-${start.getMonth()}`;

      if (!byMonth.has(key)) {
        byMonth.set(key, { title: start.toLocaleDateString(locale, { month: 'long', year: 'numeric' }), data: [] });
      }

      byMonth.get(key)?.data.push(appointment);
    }

    return [...byMonth.values()];
  }, [appointments, locale]);

  const reload = () => {
    setPage(1);
    dispatch(appointmentApi.endpoints.getAppointments.initiate({ page: 1 }, { subscribe: false, forceRefetch: true }));
  };

  return (
    <View style={styles.container}>
      <CreateBar
        disabled={!canSync}
        title={t('appointment.request_new_appointment')}
        onPress={() => router.push(routes.appointmentRequest)}
      />
      <SectionList
        contentContainerStyle={styles.content}
        keyExtractor={(appointment) => String(appointment.id)}
        ListEmptyComponent={
          isFetching ? undefined : <EmptyState icon="event-note" title={t('appointment.no_appointment')} />
        }
        ListFooterComponent={
          hasMore ? (
            <Button
              iconRight
              disabled={!canSync}
              icon={{ type: 'material', name: 'expand-more', color: theme.colors.primary }}
              loading={page > 1 && isFetching}
              title={t('appointment.show_more', { number: remaining })}
              type="clear"
              onPress={() => info && setPage(info.current_page + 1)}
            />
          ) : undefined
        }
        refreshControl={<RefreshControl enabled={canSync} refreshing={page === 1 && isFetching} onRefresh={reload} />}
        renderItem={({ item }) => (
          <View style={styles.item}>
            <AppointmentCard showActions appointment={item} onPress={() => router.push(routes.appointment(item.id))} />
          </View>
        )}
        renderSectionHeader={({ section }) => (
          <Text accessibilityRole="header" style={styles.month}>
            {section.title}
          </Text>
        )}
        sections={sections}
        stickySectionHeadersEnabled={false}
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
  },
  month: {
    color: theme.colors.text,
    fontSize: 16,
    fontWeight: FontWeight.bold,
    marginBottom: Spacing.two,
    marginTop: Spacing.two,
  },
  item: {
    marginBottom: Spacing.two,
  },
}));
