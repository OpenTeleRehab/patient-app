import { Icon, Text, useTheme } from '@rneui/themed';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { ContactAvatar } from '@/components/chat/contact-avatar';
import { FontWeight, Spacing } from '@/constants/theme';
import { selectPendingCallAction } from '@/store/call-slice';
import { useAppSelector } from '@/store/hooks';
import { makeStyles } from '@/theme/make-styles';
import { ANSWER_WAIT } from '@/utils/call-answer';

const AVATAR_SIZE = 44;
const BADGE_SIZE = 20;

// A soft blue card; the text is the normal text colour, as the brand blue on the tint is under 4.5:1 at this size
const NoticeColors = {
  background: '#EAF4FB',
  border: '#B9DBF2',
  track: '#CFE5F5',
};

// A call answered on the system call screen (or Accept while signed out) waits for the PIN: says so on Login, where
// the patient lands after unlocking, since the call screen behind the lock doesn't
export function PendingCallNotice() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const styles = useStyles();
  const reduceMotion = useReducedMotion();
  const pending = useAppSelector(selectPendingCallAction);
  const answer = pending?.action === 'answer' ? pending : null;
  const callType = answer ? t(answer.isVideo ? 'chat_message.video_call' : 'chat_message.audio_call') : '';
  const message = answer ? [answer.peerName, callType, t('call.sign_in_to_join')].filter(Boolean).join(', ') : '';
  const answeredAt = answer?.at;
  const pulse = useSharedValue(0);
  const remaining = useSharedValue(1);

  // Focus stays on the PIN cells, so the notice is announced rather than found
  useEffect(() => {
    if (message) {
      AccessibilityInfo.announceForAccessibility(message);
    }
  }, [message]);

  useEffect(() => {
    if (answeredAt === undefined || reduceMotion) {
      return;
    }

    pulse.value = withRepeat(withTiming(1, { duration: 1600, easing: Easing.out(Easing.ease) }), -1, false);

    return () => cancelAnimation(pulse);
  }, [answeredAt, pulse, reduceMotion]);

  // The bar runs down over what's left of the ringing time: once it's out, the answer is dropped
  useEffect(() => {
    if (answeredAt === undefined) {
      return;
    }

    const left = Math.max(0, answeredAt + ANSWER_WAIT - Date.now());

    remaining.value = left / ANSWER_WAIT;
    // Shows how much time is left, so it runs even with reduced motion
    remaining.value = withTiming(0, { duration: left, easing: Easing.linear, reduceMotion: ReduceMotion.Never });

    return () => cancelAnimation(remaining);
  }, [answeredAt, remaining]);

  const pulseStyle = useAnimatedStyle(() => ({
    opacity: 0.45 * (1 - pulse.value),
    transform: [{ scale: 1 + pulse.value * 0.45 }],
  }));

  const barStyle = useAnimatedStyle(() => ({ width: `${remaining.value * 100}%` }));

  if (!answer) {
    return null;
  }

  return (
    <View accessible accessibilityLabel={message} style={styles.card}>
      <View style={styles.caller}>
        <View style={styles.avatarWrap}>
          {reduceMotion ? null : <Animated.View style={[styles.pulse, pulseStyle]} />}
          {answer.peerName ? (
            <ContactAvatar name={answer.peerName} size={AVATAR_SIZE} />
          ) : (
            <View style={styles.iconAvatar}>
              <Icon color={theme.colors.white} name="person" size={26} type="material" />
            </View>
          )}
          <View style={styles.badge}>
            <Icon color={theme.colors.white} name={answer.isVideo ? 'videocam' : 'call'} size={12} type="material" />
          </View>
        </View>
        <View style={styles.callerText}>
          <Text numberOfLines={1} style={styles.name}>
            {answer.peerName ? `${answer.peerName} · ${callType}` : callType}
          </Text>
          <View style={styles.instruction}>
            <Icon color={theme.colors.primary} name="lock-open" size={16} type="material" />
            <Text style={styles.instructionText}>{t('call.sign_in_to_join')}</Text>
          </View>
        </View>
      </View>

      <View style={styles.track}>
        <Animated.View style={[styles.bar, barStyle]} />
      </View>
    </View>
  );
}

const useStyles = makeStyles((theme) => ({
  card: {
    // Login centres its content, which would shrink the card to its text
    alignSelf: 'stretch',
    backgroundColor: NoticeColors.background,
    borderColor: NoticeColors.border,
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
  },
  caller: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: Spacing.two + Spacing.one,
    padding: Spacing.two + Spacing.one,
  },
  avatarWrap: {
    alignItems: 'center',
    height: AVATAR_SIZE,
    justifyContent: 'center',
    width: AVATAR_SIZE,
  },
  pulse: {
    backgroundColor: theme.colors.primary,
    borderRadius: AVATAR_SIZE / 2,
    height: AVATAR_SIZE,
    position: 'absolute',
    width: AVATAR_SIZE,
  },
  iconAvatar: {
    alignItems: 'center',
    backgroundColor: theme.colors.primary,
    borderRadius: AVATAR_SIZE / 2,
    height: AVATAR_SIZE,
    justifyContent: 'center',
    width: AVATAR_SIZE,
  },
  badge: {
    alignItems: 'center',
    backgroundColor: theme.colors.success,
    borderColor: NoticeColors.background,
    borderRadius: BADGE_SIZE / 2,
    borderWidth: 2,
    bottom: -2,
    height: BADGE_SIZE,
    justifyContent: 'center',
    position: 'absolute',
    right: -2,
    width: BADGE_SIZE,
  },
  callerText: {
    flex: 1,
    gap: Spacing.half,
  },
  name: {
    color: theme.colors.text,
    fontSize: 15,
    fontWeight: FontWeight.semibold,
  },
  instruction: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: Spacing.one,
  },
  instructionText: {
    color: theme.colors.text,
    flex: 1,
    fontSize: 13,
  },
  track: {
    backgroundColor: NoticeColors.track,
    height: 4,
  },
  bar: {
    backgroundColor: theme.colors.primary,
    height: 4,
  },
}));
