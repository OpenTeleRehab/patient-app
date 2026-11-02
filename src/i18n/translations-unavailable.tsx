import { Button, Icon, Text, useTheme } from '@rneui/themed';
import { Image } from 'expo-image';
import { useEffect, useRef } from 'react';
import { AccessibilityInfo, View } from 'react-native';

import { FontWeight, Spacing } from '@/constants/theme';
import { useIsOnline } from '@/session/use-session';
import { makeStyles } from '@/theme/make-styles';

// The only text in the app that isn't from the server: it shows when the server's text couldn't be loaded
const TITLE = "Can't connect to the server";
const MESSAGE = 'Check that you are connected to the internet. If you are, the server may be busy, so try again later.';
const RETRY = 'Try again';

type Props = {
  isRetrying: boolean;
  onRetry: () => void;
};

// Fresh install whose first translation request failed: without it every screen would show translation keys,
// and registering needs the network anyway, so the app waits here and retries once the device is back online
export function TranslationsUnavailable({ isRetrying, onRetry }: Props) {
  const { theme } = useTheme();
  const styles = useStyles();
  const isOnline = useIsOnline();
  const wasOnline = useRef(isOnline);
  const wasRetrying = useRef(isRetrying);

  // Only when the connection comes back: online with the server down, retrying on every failure would never stop
  useEffect(() => {
    if (isOnline && !wasOnline.current) {
      onRetry();
    }

    wasOnline.current = isOnline;
  }, [isOnline, onRetry]);

  useEffect(() => {
    if (wasRetrying.current && !isRetrying) {
      AccessibilityInfo.announceForAccessibility(TITLE);
    }

    wasRetrying.current = isRetrying;
  }, [isRetrying]);

  return (
    <View style={styles.container}>
      <Image source={require('@/assets/images/splash-icon.png')} style={styles.logo} />
      <Icon
        accessibilityElementsHidden
        color={theme.colors.white}
        importantForAccessibility="no-hide-descendants"
        name="cloud-off"
        size={48}
        type="material"
      />
      <View accessible accessibilityRole="alert" style={styles.texts}>
        <Text style={styles.title}>{TITLE}</Text>
        <Text style={styles.message}>{MESSAGE}</Text>
      </View>
      <Button
        accessibilityLabel={RETRY}
        accessibilityState={{ busy: isRetrying, disabled: isRetrying }}
        buttonStyle={styles.retry}
        disabled={isRetrying}
        disabledStyle={styles.retry}
        icon={{ type: 'material', name: 'refresh', color: theme.colors.primary, size: 20 }}
        loading={isRetrying}
        loadingProps={{ color: theme.colors.primary }}
        title={RETRY}
        titleStyle={styles.retryTitle}
        onPress={onRetry}
      />
    </View>
  );
}

const useStyles = makeStyles((theme) => ({
  container: {
    alignItems: 'center',
    backgroundColor: theme.colors.primary,
    flex: 1,
    gap: Spacing.four,
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
  },
  logo: {
    height: Math.round((180 * 164) / 612),
    width: 180,
  },
  texts: {
    alignItems: 'center',
    gap: Spacing.two,
  },
  title: {
    color: theme.colors.white,
    fontSize: 18,
    fontWeight: FontWeight.bold,
    textAlign: 'center',
  },
  message: {
    color: theme.colors.white,
    fontSize: 15,
    textAlign: 'center',
  },
  retry: {
    backgroundColor: theme.colors.white,
    minHeight: 44,
  },
  retryTitle: {
    color: theme.colors.primary,
    fontWeight: FontWeight.bold,
  },
}));
