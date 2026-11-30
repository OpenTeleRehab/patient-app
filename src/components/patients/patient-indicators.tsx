import { Icon, Text, useTheme } from '@rneui/themed';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, type StyleProp, View, type ViewStyle } from 'react-native';

import { FontWeight, Spacing } from '@/constants/theme';
import { routes } from '@/navigation/routes';
import { selectChatRooms } from '@/store/chat-slice';
import { useAppSelector } from '@/store/hooks';
import { makeStyles } from '@/theme/make-styles';
import type { PhcWorkerPatient } from '@/types/patient';

function indicatorCounts(patient: PhcWorkerPatient) {
  return {
    percent: Math.max(0, Math.min(100, Number(patient.completed_percent) || 0)),
    pain: patient.total_pain_threshold ?? 0,
    appointments: (patient.invited_appointment_count ?? 0) + (patient.unread_appointment_count ?? 0),
  };
}

// `style` is for its row (e.g. a card's footer with a line above), drawn only when there's something to show
export function PatientIndicators({ patient, style }: { patient: PhcWorkerPatient; style?: StyleProp<ViewStyle> }) {
  const { t } = useTranslation();
  const rooms = useAppSelector(selectChatRooms);
  const styles = useStyles();
  const { theme } = useTheme();
  const chatUserId = patient.chat_user_id;
  const room = chatUserId ? rooms.find((item) => item.contact._id === chatUserId) : undefined;
  const unread = room?.unreads ?? 0;
  const { percent, pain, appointments } = indicatorCounts(patient);

  if (!percent && !pain && !(unread && room) && !appointments) {
    return null;
  }

  return (
    <View style={[styles.row, style]}>
      {percent > 0 && (
        <View
          accessible
          accessibilityLabel={t('common.activities.progress')}
          accessibilityRole="progressbar"
          accessibilityValue={{ min: 0, max: 100, now: percent, text: `${percent}%` }}
          style={styles.progress}
        >
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${percent}%` }]} />
          </View>
          <Text style={styles.percent}>{percent}%</Text>
        </View>
      )}
      {pain > 0 && (
        <View
          accessible
          accessibilityLabel={`${t('phc.patient.pain_threshold_alerts')}: ${pain}`}
          style={styles.indicator}
        >
          <Icon color={theme.colors.warning} name="alert-triangle" size={20} type="feather" />
          <CountBadge value={pain} />
        </View>
      )}
      {unread > 0 && room ? (
        <Pressable
          accessibilityLabel={`${t('tab.messages')}: ${unread}`}
          accessibilityRole="button"
          hitSlop={8}
          style={styles.indicator}
          onPress={() => router.push(routes.chatRoom(room.rid))}
        >
          <Icon color={theme.colors.primary} name="chat" size={20} type="material" />
          <CountBadge value={unread > 99 ? '99+' : unread} />
        </Pressable>
      ) : null}
      {appointments > 0 && (
        <Pressable
          accessibilityLabel={`${t('tab.appointments')}: ${appointments}`}
          accessibilityRole="button"
          hitSlop={8}
          style={styles.indicator}
          onPress={() => router.navigate(routes.phcAppointments)}
        >
          <Icon color={theme.colors.primary} name="event" size={20} type="material" />
          <CountBadge value={appointments} />
        </Pressable>
      )}
    </View>
  );
}

function CountBadge({ value }: { value: number | string }) {
  const styles = useStyles();

  return (
    <View style={styles.count}>
      {/* Not scaled: the count sits on the icon's corner, and the parent's label already says the number */}
      <Text maxFontSizeMultiplier={1} style={styles.countText}>
        {String(value)}
      </Text>
    </View>
  );
}

const useStyles = makeStyles((theme) => ({
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  progress: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: Spacing.one,
    minWidth: 120,
  },
  track: {
    backgroundColor: '#E5E7EB',
    borderRadius: 999,
    flex: 1,
    height: 8,
    overflow: 'hidden',
  },
  fill: {
    backgroundColor: theme.colors.success,
    borderRadius: 999,
    height: '100%',
  },
  percent: {
    color: '#5F6368',
    fontSize: 12,
    minWidth: 24,
    textAlign: 'right',
  },
  indicator: {
    padding: 6,
  },
  count: {
    alignItems: 'center',
    backgroundColor: theme.colors.errorAccent,
    borderRadius: 9,
    height: 18,
    justifyContent: 'center',
    minWidth: 18,
    paddingHorizontal: Spacing.one,
    position: 'absolute',
    right: -2,
    top: -2,
  },
  countText: {
    color: theme.colors.white,
    fontSize: 10,
    fontWeight: FontWeight.bold,
  },
}));
