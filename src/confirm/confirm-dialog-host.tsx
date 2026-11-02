import { type Colors, Icon, Text, useTheme } from '@rneui/themed';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Platform, Pressable, StyleSheet, View } from 'react-native';

import { DialogButtons } from '@/components/dialog-buttons';
import { type ConfirmOptions, type ConfirmRequest, subscribeToConfirms } from '@/confirm';
import { Spacing } from '@/constants/theme';
import { makeStyles } from '@/theme/make-styles';

const variants = (colors: Colors): Record<NonNullable<ConfirmOptions['variant']>, { icon: string; color: string }> => ({
  error: { icon: 'error-outline', color: colors.errorAccent },
  success: { icon: 'check-circle-outline', color: colors.primary },
  info: { icon: 'info-outline', color: colors.primary },
});

export function ConfirmDialogHost() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const styles = useStyles();
  const [queue, setQueue] = useState<ConfirmRequest[]>([]);

  useEffect(() => subscribeToConfirms((request) => setQueue((pending) => [...pending, request])), []);

  const current = queue[0];

  if (!current) {
    return null;
  }

  const answer = (confirmed: boolean) => {
    current.resolve(confirmed);
    setQueue((pending) => pending.filter((request) => request.id !== current.id));
  };

  const isDismissible = current.dismissible !== false;
  const variant = current.variant && variants(theme.colors)[current.variant];
  const icon = current.icon ?? variant?.icon;
  // Fills and the icon (non-text) take the brighter red; white button text on it still meets 4.5:1
  const isDanger = current.destructive || current.variant === 'error';
  const accent = isDanger ? theme.colors.errorAccent : (variant?.color ?? theme.colors.primary);
  const confirmText = current.confirmText ?? t('common.yes');

  return (
    // Our own modal rather than RNE's Dialog, which centres the box in a KeyboardAvoidingView: opened while the
    // keyboard slides down, the box jumped with it. Edge to edge, Android doesn't resize the modal's window for the
    // keyboard either, so the box stays put while the keyboard hides behind the backdrop.
    <Modal
      // A new key per request, so the next queued dialog opens fresh
      key={current.id}
      navigationBarTranslucent
      statusBarTranslucent
      transparent
      visible
      animationType="fade"
      onRequestClose={isDismissible ? () => answer(false) : () => {}}
    >
      <Pressable accessible={false} disabled={!isDismissible} style={styles.backdrop} onPress={() => answer(false)} />
      <View pointerEvents="box-none" style={styles.container}>
        <View style={styles.overlay}>
          <View style={styles.header}>
            {icon ? (
              <View
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                style={[styles.iconBadge, { backgroundColor: `${accent}1A` }]}
              >
                <Icon color={accent} name={icon} size={36} type="material" />
              </View>
            ) : null}
            <Text h4 accessibilityRole="header" h4Style={styles.title}>
              {current.title}
            </Text>
          </View>
          {current.message ? <Text style={styles.message}>{current.message}</Text> : null}
          <DialogButtons
            cancel={
              current.cancelText === null
                ? undefined
                : {
                    title: current.cancelText ?? t('common.no'),
                    onPress: () => answer(false),
                  }
            }
            color={accent}
            confirm={{
              title: confirmText,
              onPress: () => answer(true),
            }}
            textColor={isDanger ? theme.colors.error : accent}
          />
        </View>
      </View>
    </Modal>
  );
}

const useStyles = makeStyles((theme) => ({
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: theme.colors.backdrop,
  },
  container: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
  },
  overlay: {
    backgroundColor: theme.colors.white,
    borderRadius: 12,
    maxWidth: 480,
    padding: Spacing.four,
    // RNE Dialog's width
    width: '75%',
    ...Platform.select({
      android: { elevation: 2 },
      default: { shadowColor: 'rgba(0, 0, 0, .3)', shadowOffset: { width: 0, height: 1 }, shadowRadius: 4 },
    }),
  },
  header: {
    alignItems: 'center',
    gap: Spacing.three,
    marginBottom: Spacing.two,
  },
  iconBadge: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 64,
    height: 64,
    borderRadius: 32,
  },
  title: {
    color: theme.colors.text,
    fontSize: 20,
    textAlign: 'center',
  },
  message: {
    color: theme.colors.textSecondary,
    fontSize: 16,
    lineHeight: 22,
    marginBottom: Spacing.four,
    textAlign: 'center',
  },
}));
