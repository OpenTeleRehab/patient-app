import { Icon, Text, useTheme } from '@rneui/themed';
import { isRunningInExpoGo } from 'expo';
import { type PropsWithChildren, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FontWeight, Spacing } from '@/constants/theme';
import { makeStyles } from '@/theme/make-styles';

// Skipped in development builds, where emulators look rooted, and in Expo Go, which doesn't have the module
function isDeviceCompromised() {
  if (__DEV__ || isRunningInExpoGo()) {
    return false;
  }

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- loaded only where it's linked
    const JailMonkey = (require('jail-monkey') as typeof import('jail-monkey')).default;

    return JailMonkey.isJailBroken();
  } catch {
    return false;
  }
}

// Health data shouldn't be opened on a rooted or jailbroken device, where other apps can read it, so such a device
// gets only this warning, with no way past it
export function DeviceSecurityGate({ children }: PropsWithChildren) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [isCompromised] = useState(isDeviceCompromised);
  const { theme } = useTheme();
  const styles = useStyles();

  if (!isCompromised) {
    return children;
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <View accessible accessibilityRole="alert" style={styles.content}>
        <Icon color={theme.colors.errorAccent} name="warning" size={56} type="material" />
        <Text accessibilityRole="header" style={styles.title}>
          {t('device.root.detected')}
        </Text>
        <Text style={styles.message}>{t('device.root.detected.message')}</Text>
      </View>
    </View>
  );
}

const useStyles = makeStyles((theme) => ({
  container: {
    backgroundColor: theme.colors.white,
    flex: 1,
    justifyContent: 'center',
  },
  content: {
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
  },
  title: {
    color: theme.colors.text,
    fontSize: 20,
    fontWeight: FontWeight.bold,
    textAlign: 'center',
  },
  message: {
    color: theme.colors.text,
    fontSize: 16,
    textAlign: 'center',
  },
}));
