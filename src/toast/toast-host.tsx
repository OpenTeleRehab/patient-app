import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { Text } from '@rneui/themed';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Pressable } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FontWeight, Spacing } from '@/constants/theme';
import { makeStyles } from '@/theme/make-styles';
import { subscribeToToasts, type Toast, type ToastType } from '@/toast';

// Clears the bottom tab bar
const BOTTOM_OFFSET = 72;
// Long messages stay up long enough for slow readers: about 60 ms a character on top of a second to notice it
const readingTime = (message: string) => 1000 + message.length * 60;

const appearance: Record<ToastType, { icon: keyof typeof MaterialIcons.glyphMap; color: string }> = {
  // Lightened for the dark toast: the brand red and blue are under 3:1 on it (these are 4.5:1 and 5.5:1)
  success: { icon: 'check-circle', color: '#4CAF50' },
  error: { icon: 'error', color: '#FF6B66' },
  info: { icon: 'info', color: '#4FB3FF' },
};

// `bottomOffset`: above what's at the bottom of the window it's in (the tab bar by default)
export function ToastHost({ bottomOffset = BOTTOM_OFFSET }: { bottomOffset?: number }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const styles = useStyles();
  const [current, setCurrent] = useState<Toast | null>(null);

  useEffect(
    () =>
      subscribeToToasts((toast) => {
        setCurrent(toast);
        AccessibilityInfo.announceForAccessibility(toast.message);
      }),
    [],
  );

  useEffect(() => {
    if (!current) {
      return;
    }

    const timer = setTimeout(
      () => {
        // Only clear this toast: a newer one may have replaced it meanwhile
        setCurrent((shown) => (shown?.id === current.id ? null : shown));
      },
      Math.max(current.duration, readingTime(current.message)),
    );

    return () => clearTimeout(timer);
  }, [current]);

  if (!current) {
    return null;
  }

  const { icon, color } = appearance[current.type];

  return (
    <Animated.View
      key={current.id}
      entering={FadeInDown}
      exiting={FadeOutDown}
      pointerEvents="box-none"
      style={[styles.container, { bottom: insets.bottom + bottomOffset }]}
    >
      <Pressable
        accessibilityHint={t('common.close')}
        accessibilityLabel={current.message}
        accessibilityRole="alert"
        style={styles.toast}
        onPress={() => setCurrent(null)}
      >
        <MaterialIcons color={color} name={icon} size={22} />
        <Text style={styles.message}>{current.message}</Text>
      </Pressable>
    </Animated.View>
  );
}

const useStyles = makeStyles((theme) => ({
  container: {
    alignItems: 'center',
    left: Spacing.three,
    position: 'absolute',
    right: Spacing.three,
  },
  toast: {
    alignItems: 'center',
    backgroundColor: 'rgba(33, 33, 33, 0.92)',
    borderRadius: 12,
    flexDirection: 'row',
    gap: Spacing.two,
    maxWidth: 480,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + Spacing.one,
  },
  message: {
    color: theme.colors.white,
    flexShrink: 1,
    fontSize: 14,
    fontWeight: FontWeight.medium,
    lineHeight: 20,
  },
}));
