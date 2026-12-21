import { Button, type Colors, Icon, Text, useTheme } from '@rneui/themed';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { FontWeight, Spacing } from '@/constants/theme';
import { useAppointmentActions } from '@/hooks/use-appointment-actions';
import { useNow } from '@/hooks/use-now';
import { useCanSync } from '@/session/use-session';
import { selectAssistiveTechnologies } from '@/store/assistive-technology-slice';
import { useAppSelector } from '@/store/hooks';
import { selectLanguages } from '@/store/language-slice';
import { selectPatientPhcWorkers, selectTherapists } from '@/store/therapist-slice';
import { selectLanguageId } from '@/store/translation-slice';
import { makeStyles } from '@/theme/make-styles';
import type { Appointment } from '@/types/appointment';
import { canAnswerInvitation } from '@/utils/appointment';
import { careProviderName } from '@/utils/care-provider';
import { formatClockTime, fromUtc } from '@/utils/date';
import { pad } from '@/utils/pad';

type StatusTone = 'pending' | 'accepted' | 'cancelled';
type Status = { key: string; tone: StatusTone; icon: string; isCancelled?: boolean };

// Status chips: colour is always paired with an icon and the written-out label, never shown by colour alone
const STATUS_PENDING: Status = { key: 'appointment.status.pending', tone: 'pending', icon: 'schedule' };
const STATUS_ACCEPTED: Status = { key: 'appointment.status.accept', tone: 'accepted', icon: 'check-circle' };
const STATUS_CANCELLED: Status = {
  key: 'appointment.status.cancel',
  tone: 'cancelled',
  icon: 'cancel',
  isCancelled: true,
};

const statusOf = (appointment: Appointment): Status => {
  const statuses = [appointment.therapist_status, appointment.patient_status];

  if (statuses.includes('invited')) {
    return STATUS_PENDING;
  }

  if (statuses.includes('rejected')) {
    return STATUS_CANCELLED;
  }

  return STATUS_ACCEPTED;
};

// Chip text and fill per tone; accepted / cancelled come from the theme, pending stays a neutral grey (≥4.5:1 on tint).
// Accepted and declined are filled, with white text (4.7:1 on primary, 4.6:1 on `errorAccent`): primary text on a
// light blue tint falls under 4.5:1 at 13 px
const statusChipColors = (colors: Colors): Record<StatusTone, { color: string; tint: string }> => ({
  pending: { color: '#4A4F57', tint: '#EEF0F2' },
  accepted: { color: colors.white, tint: colors.primary },
  cancelled: { color: colors.white, tint: colors.errorAccent },
});

// These replace the theme's buttonStyle and titleProps (two buttons share a row, with a smaller title shrunk to
// fit), so they repeat what they need of them
export const actionButtonProps = {
  // At most half the row, so a button left alone (Decline once accepted) keeps the size it has beside another
  containerStyle: { flex: 1, maxWidth: '50%' },
  buttonStyle: { borderRadius: 8, minHeight: 40, paddingHorizontal: Spacing.two },
  // Drawn 40 px high, but the pressable around it keeps the 44 px touch target (RNE's wrapper clips, so hitSlop
  // wouldn't reach outside it on Android)
  style: { paddingVertical: Spacing.half },
  titleStyle: {
    fontSize: 15,
    fontWeight: FontWeight.bold,
    // Android's line box leaves room for descenders below, so a word without any ("Edit", "Cancel") sat about 1.5 dp
    // above the icon's centre; padding the top only moves it down by half that difference
    ...Platform.select({ android: { paddingBottom: 0, paddingTop: 3 } }),
  },
  // Two lines before shrinking, so large system text wraps rather than being scaled back down
  titleProps: { maxFontSizeMultiplier: 1.4, numberOfLines: 2, adjustsFontSizeToFit: true },
} as const;

function InvitationActions({ appointment }: { appointment: Appointment }) {
  const styles = useStyles();
  const { theme } = useTheme();
  const { t } = useTranslation();
  const canSync = useCanSync();
  const { accept, decline } = useAppointmentActions();
  // The buttons go once it starts, also on a screen left open
  const now = useNow([fromUtc(appointment.start_date).getTime()]);

  if (!canAnswerInvitation(appointment, now)) {
    return null;
  }

  const alreadyAccepted = appointment.patient_status === 'accepted';

  return (
    <View style={styles.actions}>
      {alreadyAccepted ? null : (
        <Button
          icon={{ type: 'material', name: 'event-available', color: theme.colors.white, size: 18 }}
          size="sm"
          title={t('appointment.invitation.accept')}
          {...actionButtonProps}
          disabled={!canSync}
          onPress={() => accept(appointment)}
        />
      )}
      <Button
        icon={{ type: 'material', name: 'event-busy', color: theme.colors.white, size: 18 }}
        size="sm"
        title={t('appointment.invitation.decline')}
        {...actionButtonProps}
        color={theme.colors.errorAccent}
        disabled={!canSync}
        onPress={() => decline(appointment)}
      />
    </View>
  );
}

type AppointmentCardProps = {
  appointment: Appointment;
  showActions?: boolean;
  // With actions, a card wrapped in a button would be one element to screen readers, hiding Accept / Decline: so
  // the card takes the touch and the actions stay separate elements
  onPress?: () => void;
};

export function AppointmentCard({ appointment, showActions, onPress }: AppointmentCardProps) {
  const styles = useStyles();
  const { theme } = useTheme();
  const { t } = useTranslation();
  const languageId = useAppSelector(selectLanguageId);
  const locale = useAppSelector(selectLanguages).find((language) => language.id === languageId)?.code;
  const therapists = useAppSelector(selectTherapists);
  const phcWorkers = useAppSelector(selectPatientPhcWorkers);
  const assistiveTechnologies = useAppSelector(selectAssistiveTechnologies);

  const start = fromUtc(appointment.start_date);
  const end = fromUtc(appointment.end_date);
  const time = (date: Date) => formatClockTime(date);
  const status = statusOf(appointment);
  const chip = statusChipColors(theme.colors)[status.tone];
  const isWithPhcWorker = phcWorkers.some((worker) => worker.id === Number(appointment.therapist_id));
  const provider = careProviderName(appointment.therapist_id, therapists, phcWorkers);
  const followUp = appointment.assistive_technology as { assistive_technology_id?: number } | null | undefined;
  const followUpName = followUp
    ? assistiveTechnologies.find((item) => item.id === followUp.assistive_technology_id)?.name
    : undefined;
  const note = appointment.note?.trim();
  const cancelled = status.isCancelled && styles.cancelled;
  const withWhom = `${t('appointment.appointment_with')} ${t(isWithPhcWorker ? 'appointment.phc_worker' : 'appointment.therapist')}${
    appointment.type ? ` (${t(`appointment.type.${appointment.type}`)})` : ''
  }`;
  const noteText = followUp
    ? `${t('appointment.at_follow_up', { name: followUpName ?? '' })}${note ? ` : ${note}` : ''}`
    : note;
  // The date block sits outside the grouped details, so the whole card is spelled out once here
  const cardLabel = [
    start.toLocaleDateString(locale, { dateStyle: 'long' }),
    `${time(start)} - ${time(end)}`,
    withWhom,
    provider,
    noteText,
    t(status.key),
  ]
    .filter(Boolean)
    .join(', ');

  const content = (
    <>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.date}>
        <Text style={styles.month}>{start.toLocaleDateString(locale, { month: 'short' })}</Text>
        <Text style={styles.day}>{pad(start.getDate())}</Text>
      </View>
      <View style={styles.details}>
        <View
          // Read as one, also without a press (Home)
          accessible
          accessibilityActions={onPress ? [{ name: 'activate' }] : undefined}
          accessibilityLabel={cardLabel}
          accessibilityRole={onPress ? 'button' : undefined}
          style={styles.info}
          onAccessibilityAction={onPress}
        >
          <Text style={[styles.time, cancelled]}>
            {time(start)} - {time(end)}
          </Text>
          <View style={styles.divider} />
          <Text style={[styles.text, cancelled]}>
            {t('appointment.appointment_with')}{' '}
            <Text style={styles.bold}>{t(isWithPhcWorker ? 'appointment.phc_worker' : 'appointment.therapist')}</Text>
            {!!appointment.type && (
              <>
                {' '}
                <Text style={styles.bold}>({t(`appointment.type.${appointment.type}`)})</Text>
              </>
            )}
          </Text>
          {!!provider && <Text style={[styles.provider, cancelled]}>{provider}</Text>}
          {followUp ? (
            <Text numberOfLines={1} style={styles.text}>
              {t('appointment.at_follow_up', { name: followUpName ?? '' })}
              {note ? ` : ${note}` : ''}
            </Text>
          ) : (
            !!note && (
              <Text numberOfLines={1} style={styles.text}>
                {note}
              </Text>
            )
          )}
          <View style={[styles.statusChip, { backgroundColor: chip.tint }]}>
            <Icon color={chip.color} name={status.icon} size={16} type="material" />
            <Text style={[styles.status, { color: chip.color }]}>{t(status.key)}</Text>
          </View>
        </View>
        {showActions ? <InvitationActions appointment={appointment} /> : null}
      </View>
    </>
  );

  if (!onPress) {
    return <View style={styles.card}>{content}</View>;
  }

  return (
    <Pressable accessible={false} style={({ pressed }) => [styles.card, pressed && styles.pressed]} onPress={onPress}>
      {content}
    </Pressable>
  );
}

const useStyles = makeStyles((theme) => ({
  card: {
    backgroundColor: theme.colors.white,
    borderColor: theme.colors.inputBackground,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    flexDirection: 'row',
    gap: Spacing.two + Spacing.one,
    padding: Spacing.two + Spacing.one,
  },
  date: {
    alignItems: 'center',
    backgroundColor: theme.colors.primary,
    borderRadius: 8,
    justifyContent: 'center',
    minWidth: 64,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.two,
    alignSelf: 'flex-start',
  },
  month: {
    color: theme.colors.white,
    fontSize: 14,
    textTransform: 'uppercase',
  },
  day: {
    color: theme.colors.white,
    fontSize: 26,
    fontWeight: FontWeight.bold,
  },
  details: {
    flex: 1,
    gap: Spacing.one,
  },
  info: {
    gap: Spacing.one,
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
  },
  bold: {
    fontWeight: FontWeight.bold,
  },
  provider: {
    color: theme.colors.primary,
    fontWeight: FontWeight.bold,
  },
  statusChip: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: 999,
    flexDirection: 'row',
    gap: Spacing.one,
    marginTop: Spacing.one,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
  },
  status: {
    fontSize: 13,
    // Android draws a 13 px label's capitals about 1 px below the 16 px icon's centre; a transform lifts it without
    // changing the chip's height
    ...Platform.select({ android: { transform: [{ translateY: -1 }] } }),
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.two,
    // With the pressable's Spacing.half above the button, an 8 px gap
    marginTop: Spacing.one + Spacing.half,
  },
  pressed: {
    opacity: 0.85,
  },
  cancelled: {
    color: theme.colors.textSecondary,
    textDecorationLine: 'line-through',
  },
}));
