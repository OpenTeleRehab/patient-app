import { Button, Text, useTheme } from '@rneui/themed';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';

import { Stack } from '@/components/layout';
import { MainScreen } from '@/components/main-screen';
import { FontWeight, Spacing } from '@/constants/theme';
import { useFindAppointment } from '@/hooks/use-appointment';
import { useAppointmentActions } from '@/hooks/use-appointment-actions';
import { useNow } from '@/hooks/use-now';
import { routes } from '@/navigation/routes';
import { useCanSync } from '@/session/use-session';
import { useAppSelector } from '@/store/hooks';
import { selectLanguages } from '@/store/language-slice';
import { selectPatientPhcWorkers, selectTherapists } from '@/store/therapist-slice';
import { selectLanguageId } from '@/store/translation-slice';
import { makeStyles } from '@/theme/make-styles';
import { canAnswerInvitation, canCancelRequest, canEditRequest } from '@/utils/appointment';
import { careProviderName } from '@/utils/care-provider';
import { formatClockTime, formatDayMonthYear, fromUtc } from '@/utils/date';

export default function AppointmentDetailScreen() {
  const styles = useStyles();
  const { theme } = useTheme();
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ id: string }>();
  const { appointment, isSearching } = useFindAppointment(Number(params.id));
  const canSync = useCanSync();
  const { accept, decline, cancel } = useAppointmentActions();
  const languageId = useAppSelector(selectLanguageId);
  const locale = useAppSelector(selectLanguages).find((language) => language.id === languageId)?.code;
  const therapists = useAppSelector(selectTherapists);
  const phcWorkers = useAppSelector(selectPatientPhcWorkers);
  // The actions go once it starts, also on a screen left open
  const now = useNow(appointment ? [fromUtc(appointment.start_date).getTime()] : []);

  if (!appointment) {
    return (
      <MainScreen title={t('appointment')} onBack={() => router.back()}>
        {isSearching ? (
          <ActivityIndicator accessibilityLabel={t('common.loading')} color={theme.colors.primary} size="large" />
        ) : (
          <Text style={styles.missing}>{t('appointment.no_appointment')}</Text>
        )}
      </MainScreen>
    );
  }

  const start = fromUtc(appointment.start_date);
  const end = fromUtc(appointment.end_date);
  const time = (date: Date) => formatClockTime(date);
  const provider = careProviderName(appointment.therapist_id, therapists, phcWorkers);
  const note = appointment.note?.trim();

  const afterAction = (done: boolean) => {
    if (done) {
      router.back();
    }
  };

  return (
    <MainScreen title={t('appointment')} onBack={() => router.back()}>
      <Stack space={Spacing.two}>
        <Stack space={Spacing.half}>
          <Text style={styles.date}>{formatDayMonthYear(start, locale)}</Text>
          <Text style={styles.time}>
            {time(start)} - {time(end)}
          </Text>
        </Stack>
        <View style={styles.divider} />
        <Stack space={Spacing.half}>
          <Text style={styles.text}>{t('appointment.appointment_with')}</Text>
          <Text style={styles.provider}>
            {provider}
            {!!appointment.type && ` (${t(`appointment.type.${appointment.type}`)})`}
          </Text>
        </Stack>
        {!!note && (
          <>
            <View style={styles.divider} />
            <Text style={styles.text}>{note}</Text>
          </>
        )}
        <View style={styles.divider} />

        {canCancelRequest(appointment, now) ? (
          <View style={styles.actions}>
            {/* Only until the care provider has answered */}
            {canEditRequest(appointment, now) ? (
              <Button
                disabled={!canSync}
                icon={{ type: 'material', name: 'edit', color: theme.colors.white, size: 18 }}
                title={t('common.edit')}
                onPress={() => router.push(routes.appointmentEdit(appointment.id))}
              />
            ) : null}
            <Button
              color={theme.colors.errorAccent}
              disabled={!canSync}
              icon={{ type: 'material', name: 'delete', color: theme.colors.white, size: 18 }}
              title={t('common.cancel')}
              onPress={async () => afterAction(await cancel(appointment))}
            />
          </View>
        ) : null}
        {canAnswerInvitation(appointment, now) && (
          <View style={styles.actions}>
            {appointment.patient_status !== 'accepted' && (
              <Button
                disabled={!canSync}
                icon={{ type: 'material', name: 'event-available', color: theme.colors.white, size: 18 }}
                title={t('appointment.invitation.accept')}
                onPress={async () => afterAction(await accept(appointment))}
              />
            )}
            <Button
              color={theme.colors.errorAccent}
              disabled={!canSync}
              icon={{ type: 'material', name: 'event-busy', color: theme.colors.white, size: 18 }}
              title={t('appointment.invitation.decline')}
              onPress={async () => afterAction(await decline(appointment))}
            />
          </View>
        )}
      </Stack>
    </MainScreen>
  );
}

const useStyles = makeStyles((theme) => ({
  date: {
    color: theme.colors.primary,
    fontSize: 14,
    fontWeight: FontWeight.bold,
  },
  time: {
    color: theme.colors.error,
    fontSize: 16,
    fontWeight: FontWeight.bold,
  },
  divider: {
    backgroundColor: theme.colors.inputBackground,
    height: 1,
    marginVertical: Spacing.one,
  },
  text: {
    color: theme.colors.text,
    fontSize: 14,
  },
  provider: {
    color: theme.colors.text,
    fontSize: 14,
    fontWeight: FontWeight.bold,
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  missing: {
    color: theme.colors.textSecondary,
    textAlign: 'center',
  },
}));
