import { skipToken } from '@reduxjs/toolkit/query/react';
import { Button, Icon, Text, useTheme } from '@rneui/themed';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';

import { useCallPermissions } from '@/call/use-call-permissions';
import { AppointmentCard } from '@/components/appointment-card';
import { HeaderBar } from '@/components/header-bar';
import { ProgressRing } from '@/components/home/progress-ring';
import { DrawerButton } from '@/components/navigation/drawer-button';
import { FontWeight, Spacing } from '@/constants/theme';
import { useNow } from '@/hooks/use-now';
import { routes } from '@/navigation/routes';
import { useCanSync } from '@/session/use-session';
import { selectTodayActivitySummary, selectTreatmentPlan } from '@/store/activity-slice';
import { useGetTreatmentPlanQuery } from '@/store/api/activity-api';
import { useGetAppointmentsQuery } from '@/store/api/appointment-api';
import { useGetAssistiveTechnologiesQuery } from '@/store/api/assistive-technology-api';
import { formatLocalIsoDate } from '@/store/api/date-params';
import { useGetPhcWorkersByIdsQuery, useGetTherapistsByIdsQuery } from '@/store/api/therapist-api';
import { selectUpcomingAppointments } from '@/store/appointment-slice';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { indicatorsChanged } from '@/store/indicator-slice';
import { selectLanguageId } from '@/store/translation-slice';
import { selectProfile } from '@/store/user-slice';
import { makeStyles } from '@/theme/make-styles';
import { fromUtc } from '@/utils/date';

// The ring (or mascot) shrinks to fit the screen above the pinned appointment card, down to RING_MIN; below that
// the page scrolls
const RING_MAX = 250;
const RING_MIN = 140;
// Around the ring inside the scrolling area: its padding (top and bottom), the hero's, and the gap to the text
const MASCOT_HEIGHT = 255;
const MASCOT_WIDTH = 300;
const RING_SURROUND = 2 * Spacing.three + 2 * Spacing.four + Spacing.two;

const presentIds = (ids: (number | null | undefined)[]) => ids.filter((id): id is number => !!id);

export default function HomeScreen() {
  const { t } = useTranslation();
  const styles = useStyles();
  const { theme } = useTheme();
  const dispatch = useAppDispatch();
  const canSync = useCanSync();
  const languageId = useAppSelector(selectLanguageId);
  const profile = useAppSelector(selectProfile);
  const isKidTheme = !!profile?.kid_theme;

  useCallPermissions();

  // Refreshed when online; the persisted copies are what's shown
  const { isFetching: isFetchingPlan } = useGetTreatmentPlanQuery(canSync ? languageId : skipToken);

  useGetAppointmentsQuery(canSync ? undefined : skipToken);
  useGetAssistiveTechnologiesQuery(canSync ? languageId : skipToken);
  const therapistIds = presentIds([profile?.therapist_id, ...(profile?.secondary_therapists ?? [])]);
  const phcWorkerIds = presentIds([profile?.phc_worker_id, ...(profile?.supplementary_phc_workers ?? [])]);

  useGetTherapistsByIdsQuery(canSync && therapistIds.length ? therapistIds : skipToken);
  useGetPhcWorkersByIdsQuery(canSync && phcWorkerIds.length ? phcWorkerIds : skipToken);

  const treatmentPlan = useAppSelector(selectTreatmentPlan);
  const today = formatLocalIsoDate();
  const summary = useAppSelector((state) => selectTodayActivitySummary(state, today));
  const appointments = useAppSelector(selectUpcomingAppointments);
  const percentage = summary.all ? (summary.completed * 100) / summary.all : 0;

  // Renewed as each one ends, so the next one takes its place on a screen left open
  const now = useNow(appointments.map((appointment) => fromUtc(appointment.end_date).getTime()));

  // The saved list may be stale offline: leave out the ones already over or declined, and don't rely on its order
  const { nextAppointment, hasAppointmentToday } = useMemo(() => {
    const upcoming = appointments.filter(
      (appointment) =>
        fromUtc(appointment.end_date) > now &&
        appointment.therapist_status !== 'rejected' &&
        appointment.patient_status !== 'rejected',
    );
    const next = upcoming.reduce<(typeof upcoming)[number] | undefined>(
      (earliest, appointment) =>
        !earliest || fromUtc(appointment.start_date) < fromUtc(earliest.start_date) ? appointment : earliest,
      undefined,
    );

    return {
      nextAppointment: next,
      hasAppointmentToday: upcoming.some(
        (appointment) => fromUtc(appointment.end_date).toDateString() === now.toDateString(),
      ),
    };
  }, [appointments, now]);

  // The Appointments tab badge: an appointment today
  useEffect(() => {
    dispatch(
      indicatorsChanged({
        hasAppointment: hasAppointmentToday,
      }),
    );
  }, [dispatch, hasAppointmentToday]);

  const goToActivities = () => router.navigate(routes.activities);
  const [viewportHeight, setViewportHeight] = useState(0);
  const [textHeight, setTextHeight] = useState(0);
  // The text block's height doesn't depend on the ring's, so measuring both doesn't loop
  const ringSize = viewportHeight
    ? Math.round(Math.min(RING_MAX, Math.max(RING_MIN, viewportHeight - textHeight - RING_SURROUND)))
    : RING_MAX;
  const ringScale = ringSize / RING_MAX;

  return (
    <View style={styles.container}>
      <HeaderBar
        left={
          <Image
            accessible
            accessibilityLabel="OpenTeleRehab"
            accessibilityRole="image"
            contentFit="contain"
            source={require('@/assets/images/auth/logo-white.png')}
            style={styles.logo}
          />
        }
        right={
          <>
            {isKidTheme ? (
              <Icon
                accessibilityLabel={t('common.go.to.achievement')}
                accessibilityRole="button"
                color={theme.colors.white}
                containerStyle={styles.headerButton}
                name="trophy"
                type="material-community"
                onPress={() => router.push(routes.achievements)}
              />
            ) : null}
            <DrawerButton />
          </>
        }
      />
      <ScrollView
        contentContainerStyle={styles.scroll}
        style={styles.scrollView}
        onLayout={(event) => setViewportHeight(event.nativeEvent.layout.height)}
      >
        <View style={styles.hero}>
          {isKidTheme ? (
            <Pressable accessibilityLabel={t('common.home.mascot')} accessibilityRole="button" onPress={goToActivities}>
              <Image
                source={require('@/assets/images/home/quacker-waving.gif')}
                style={{ height: MASCOT_HEIGHT * ringScale, width: MASCOT_WIDTH * ringScale }}
              />
            </Pressable>
          ) : (
            summary.all > 0 && (
              <Pressable
                accessibilityLabel={t('common.activities.progress')}
                accessibilityRole="button"
                accessibilityValue={{ text: `${summary.completed}/${summary.all}` }}
                onPress={goToActivities}
              >
                <ProgressRing
                  color={theme.colors.white}
                  percentage={percentage}
                  size={ringSize}
                  strokeWidth={Math.max(12, 20 * ringScale)}
                  trackColor="rgba(255, 255, 255, 0.3)"
                >
                  <Text
                    adjustsFontSizeToFit
                    numberOfLines={1}
                    style={[styles.ringLabel, { fontSize: Math.max(13, 18 * ringScale) }]}
                  >
                    {t('common.completed')}
                  </Text>
                  <Text
                    adjustsFontSizeToFit
                    numberOfLines={1}
                    style={[styles.ringCount, { fontSize: Math.max(24, 40 * ringScale) }]}
                  >
                    <Text style={styles.ringDone}>{summary.completed}</Text>/{summary.all}
                  </Text>
                </ProgressRing>
              </Pressable>
            )
          )}

          <View style={styles.heroText} onLayout={(event) => setTextHeight(event.nativeEvent.layout.height)}>
            <Text accessibilityRole="header" style={styles.greeting}>
              {t('common.hi')}, {profile?.first_name}!
            </Text>
            {summary.all > 0 ? (
              <>
                <Text style={styles.lead}>
                  {t('home.activity.completed', { number: `${summary.completed}/${summary.all}` })}
                </Text>
                <Button
                  buttonStyle={styles.startButton}
                  containerStyle={styles.startContainer}
                  title={t('common.start')}
                  titleStyle={styles.startTitle}
                  onPress={goToActivities}
                />
              </>
            ) : isFetchingPlan && !treatmentPlan ? (
              <ActivityIndicator
                accessibilityLabel={t('common.loading')}
                color={theme.colors.white}
                size="large"
                style={styles.loading}
              />
            ) : (
              <Text style={styles.lead}>{t('home.no.activity.for.today')}</Text>
            )}
          </View>
        </View>
      </ScrollView>
      {nextAppointment ? (
        <View style={styles.appointment}>
          <AppointmentCard
            showActions
            appointment={nextAppointment}
            onPress={() => router.push(routes.appointment(nextAppointment.id))}
          />
        </View>
      ) : null}
    </View>
  );
}

const useStyles = makeStyles((theme) => ({
  container: {
    backgroundColor: theme.colors.primary,
    flex: 1,
  },
  logo: {
    height: 40,
    width: 150,
  },
  headerButton: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    minWidth: 44,
  },
  scrollView: {
    flex: 1,
  },
  scroll: {
    flexGrow: 1,
    padding: Spacing.three,
  },
  hero: {
    alignItems: 'center',
    flexGrow: 1,
    gap: Spacing.two,
    justifyContent: 'center',
    paddingVertical: Spacing.four,
  },
  heroText: {
    alignItems: 'center',
    alignSelf: 'stretch',
    gap: Spacing.two,
  },
  ringLabel: {
    color: theme.colors.white,
  },
  ringCount: {
    color: theme.colors.white,
  },
  ringDone: {
    color: theme.colors.white,
    fontWeight: FontWeight.bold,
  },
  greeting: {
    color: theme.colors.white,
    fontSize: 20,
    fontWeight: FontWeight.bold,
    marginTop: Spacing.three,
    textAlign: 'center',
  },
  lead: {
    color: theme.colors.white,
    fontSize: 16,
    fontWeight: FontWeight.bold,
    textAlign: 'center',
  },
  startContainer: {
    marginTop: Spacing.three,
  },
  startButton: {
    backgroundColor: theme.colors.white,
  },
  startTitle: {
    color: theme.colors.primary,
    fontWeight: FontWeight.bold,
  },
  loading: {
    marginTop: Spacing.four,
  },
  appointment: {
    paddingBottom: Spacing.three,
    paddingHorizontal: Spacing.three,
  },
}));
