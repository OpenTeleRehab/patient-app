import { Button, type Colors, Icon, Text, useTheme } from '@rneui/themed';
import { router } from 'expo-router';
import { useEffect, useEffectEvent, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, type HostInstance, Platform, StyleSheet, View } from 'react-native';

import { actionButtonProps } from '@/components/appointment-card';
import { FontWeight, Spacing } from '@/constants/theme';
import { useNow } from '@/hooks/use-now';
import { usePhcAppointmentActions } from '@/hooks/use-phc-appointment-actions';
import { routes } from '@/navigation/routes';
import { useCanSync } from '@/session/use-session';
import { useAppSelector } from '@/store/hooks';
import { selectLanguages } from '@/store/language-slice';
import { selectLanguageId } from '@/store/translation-slice';
import { selectProfile } from '@/store/user-slice';
import { makeStyles } from '@/theme/make-styles';
import { formatClockTime, fromUtc } from '@/utils/date';
import { pad } from '@/utils/pad';
import {
  canEditPhcAppointment,
  isOwnAppointment,
  isPastAppointment,
  otherPersonName,
  ownStatus,
  type PhcAppointmentItem,
  phcAppointmentStatus,
  recipientTypeOf,
} from '@/utils/phc-appointment';

// Status chips: colour is always paired with an icon and the written-out label, never shown by colour alone
const statusChips = {
  pending: { key: 'phc.appointment.status.pending', icon: 'schedule' },
  declined: { key: 'phc.appointment.status.cancel', icon: 'cancel' },
  accepted: { key: 'phc.appointment.status.accept', icon: 'check-circle' },
};

// Chip text and fill per status; declined / accepted come from the theme, pending stays a neutral grey (≥4.5:1 on tint).
// Accepted and declined are filled, with white text (4.7:1 on primary, 4.6:1 on `errorAccent`): primary text on a
// light blue tint falls under 4.5:1 at 13 px
const statusChipColors = (colors: Colors) => ({
  pending: { color: '#4A4F57', tint: '#EEF0F2' },
  declined: { color: colors.white, tint: colors.errorAccent },
  accepted: { color: colors.white, tint: colors.primary },
});

// After the list has scrolled to the card: screen readers can't focus one off screen
const FOCUS_DELAY = 800;

type PhcAppointmentCardProps = {
  item: PhcAppointmentItem;
  // The one a tapped notification is about: outlined
  highlighted?: boolean;
  // Focused for screen readers when shown, until `onFocused`: the list redraws cards scrolled back into view, which
  // must not take the focus again
  shouldFocus?: boolean;
  onFocused?: () => void;
};

export function PhcAppointmentCard({
  item,
  highlighted = false,
  shouldFocus = false,
  onFocused,
}: PhcAppointmentCardProps) {
  const { t } = useTranslation();
  const canSync = useCanSync();
  const styles = useStyles();
  const { theme } = useTheme();
  const userId = useAppSelector(selectProfile)?.id;
  const languageId = useAppSelector(selectLanguageId);
  const locale = useAppSelector(selectLanguages).find((language) => language.id === languageId)?.code;
  const { accept, decline, cancel } = usePhcAppointmentActions();
  const summary = useRef<HostInstance>(null);
  const focused = useEffectEvent(() => onFocused?.());

  useEffect(() => {
    if (!shouldFocus) {
      return;
    }

    const timer = setTimeout(() => {
      if (summary.current) {
        AccessibilityInfo.sendAccessibilityEvent(summary.current, 'focus');
        focused();
      }
    }, FOCUS_DELAY);

    return () => clearTimeout(timer);
  }, [shouldFocus]);

  const { appointment } = item;
  const start = fromUtc(appointment.start_date);
  const end = fromUtc(appointment.end_date);
  // Its actions go once it starts, also on a list left open
  const now = useNow([start.getTime()]);
  const time = (date: Date) => formatClockTime(date);
  const status = phcAppointmentStatus(item);
  const statusStyle = statusChips[status];
  const chip = statusChipColors(theme.colors)[status];
  const isOwn = isOwnAppointment(item, userId);
  const isPast = isPastAppointment(item, now);
  const answer = ownStatus(item, userId);
  const alreadyAccepted = answer === 'accepted';
  const note = appointment.note?.trim();
  const person = otherPersonName(item, userId);
  const cancelled = status === 'declined' && styles.cancelled;
  const withWhom = `${t('phc.appointment.appointment_with')} ${t(`phc.appointment.${recipientTypeOf(item)}`)}${
    appointment.type ? ` (${t(`appointment.type.${appointment.type}`)})` : ''
  }`;
  // The date block sits outside the grouped details, so the whole card is spelled out once here
  const cardLabel = [
    start.toLocaleDateString(locale, { dateStyle: 'long' }),
    `${time(start)} - ${time(end)}`,
    withWhom,
    person,
    note,
    t(statusStyle.key),
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <View style={styles.card}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.date}>
        <Text style={styles.month}>{start.toLocaleDateString(locale, { month: 'short' })}</Text>
        <Text style={styles.day}>{pad(start.getDate())}</Text>
      </View>
      <View style={styles.details}>
        {/* Read as one element; the buttons below stay separate */}
        <View ref={summary} accessible accessibilityLabel={cardLabel} style={styles.summary}>
          <Text style={[styles.time, cancelled]}>
            {time(start)} - {time(end)}
          </Text>
          <View style={styles.divider} />
          <Text style={[styles.text, cancelled]}>
            {t('phc.appointment.appointment_with')}{' '}
            <Text style={styles.bold}>{t(`phc.appointment.${recipientTypeOf(item)}`)}</Text>
            {!!appointment.type && (
              <>
                {' '}
                <Text style={styles.bold}>({t(`appointment.type.${appointment.type}`)})</Text>
              </>
            )}
          </Text>
          <Text style={[styles.person, cancelled]}>{person}</Text>
          {!!note && (
            <Text numberOfLines={3} style={styles.text}>
              {note}
            </Text>
          )}
          <View style={styles.chips}>
            <View style={[styles.chip, { backgroundColor: chip.tint }]}>
              <Icon color={chip.color} name={statusStyle.icon} size={16} type="material" />
              <Text style={[styles.chipText, { color: chip.color }]}>{t(statusStyle.key)}</Text>
            </View>
          </View>
        </View>

        {isOwn && !isPast ? (
          <View style={styles.actions}>
            {canEditPhcAppointment(item, now) ? (
              <Button
                icon={{ type: 'material', name: 'edit', color: theme.colors.white, size: 18 }}
                size="sm"
                title={t('phc.appointment.button.edit')}
                {...actionButtonProps}
                disabled={!canSync}
                onPress={() => router.push(routes.phcAppointmentForm({ kind: item.kind, id: appointment.id }))}
              />
            ) : null}
            <Button
              icon={{ type: 'material', name: 'delete', color: theme.colors.white, size: 18 }}
              size="sm"
              title={t('phc.appointment.button.cancel')}
              {...actionButtonProps}
              color={theme.colors.errorAccent}
              disabled={!canSync}
              onPress={() => cancel(item)}
            />
          </View>
        ) : !isOwn && !isPast && answer !== 'rejected' ? (
          <View style={styles.actions}>
            {alreadyAccepted ? null : (
              <Button
                icon={{ type: 'material', name: 'event-available', color: theme.colors.white, size: 18 }}
                size="sm"
                title={t('phc.appointment.button.accept')}
                {...actionButtonProps}
                disabled={!canSync}
                onPress={() => accept(item)}
              />
            )}
            <Button
              icon={{ type: 'material', name: 'event-busy', color: theme.colors.white, size: 18 }}
              size="sm"
              title={t('phc.appointment.button.decline')}
              {...actionButtonProps}
              color={theme.colors.errorAccent}
              disabled={!canSync}
              onPress={() => decline(item)}
            />
          </View>
        ) : null}
      </View>
      {/* Over the card rather than a wider border, which moved its content and changed its height */}
      {highlighted ? <View style={styles.highlight} /> : null}
    </View>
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
  highlight: {
    borderColor: theme.colors.primary,
    borderRadius: 12,
    borderWidth: 2,
    // Over the card's own hairline border, which is outside the box absolute children are placed in
    bottom: -StyleSheet.hairlineWidth,
    left: -StyleSheet.hairlineWidth,
    pointerEvents: 'none',
    position: 'absolute',
    right: -StyleSheet.hairlineWidth,
    top: -StyleSheet.hairlineWidth,
  },
  date: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: theme.colors.primary,
    borderRadius: 8,
    justifyContent: 'center',
    minWidth: 64,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.two,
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
  summary: {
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
  person: {
    color: theme.colors.primary,
    fontWeight: FontWeight.bold,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.one,
    marginTop: Spacing.one,
  },
  chip: {
    alignItems: 'center',
    borderRadius: 999,
    flexDirection: 'row',
    gap: Spacing.one,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
  },
  chipText: {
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
  cancelled: {
    color: theme.colors.textSecondary,
    textDecorationLine: 'line-through',
  },
}));
