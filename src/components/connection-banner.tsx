import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useNetInfo } from '@react-native-community/netinfo';
import { Text } from '@rneui/themed';
import { createContext, type PropsWithChildren, useContext, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';

import { FontWeight, Spacing } from '@/constants/theme';
import { makeStyles } from '@/theme/make-styles';

type ConnectionProblem = 'offline' | 'no-internet';

const BANNER_HEIGHT = 40;
// Opaque, so the text's contrast doesn't depend on what's behind: the old 25% red over white. #A51B16 is 5.1:1 on it
// (the brand red was 3.1:1)
const BANNER_BACKGROUND = '#F9C8C7';
const BANNER_TEXT = '#A51B16';

const BannerHeightContext = createContext(0);

// A `KeyboardAvoidingView` needs this as `keyboardVerticalOffset`: it measures itself within its parent, so it
// doesn't know the screen moved down, and leaves that much of the bottom under the keyboard
export const useConnectionBannerHeight = () => useContext(BannerHeightContext);

function useConnectionProblem(): ConnectionProblem | null {
  const { isConnected, isInternetReachable } = useNetInfo();

  // null means NetInfo doesn't know yet: show nothing rather than a false alarm
  if (isConnected === false) {
    return 'offline';
  }

  if (isConnected && isInternetReachable === false) {
    return 'no-internet';
  }

  return null;
}

// Takes the status bar inset itself, so screens below it don't add the inset a second time
export function ConnectionBanner({ children }: PropsWithChildren) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const problem = useConnectionProblem();
  const styles = useStyles();
  // Measured: a long message wraps at large text sizes, and the banner grows with it
  const [contentHeight, setContentHeight] = useState(BANNER_HEIGHT);

  const message = problem === 'offline' ? t('common.offline') : t('common.no_internet');

  // Same tree with or without the banner: switching shape would remount the navigator and lose its state
  return (
    <>
      {problem ? (
        <View
          accessibilityLiveRegion="polite"
          accessibilityRole="alert"
          style={[styles.banner, { paddingTop: insets.top }]}
        >
          <View style={styles.content} onLayout={(event) => setContentHeight(event.nativeEvent.layout.height)}>
            <MaterialIcons
              accessibilityElementsHidden
              color={BANNER_TEXT}
              importantForAccessibility="no"
              name={problem === 'offline' ? 'cloud-off' : 'wifi-off'}
              size={20}
            />
            <Text style={styles.text}>{message}</Text>
          </View>
        </View>
      ) : null}
      <SafeAreaInsetsContext.Provider value={problem ? { ...insets, top: 0 } : insets}>
        <BannerHeightContext.Provider value={problem ? insets.top + contentHeight : 0}>
          {children}
        </BannerHeightContext.Provider>
      </SafeAreaInsetsContext.Provider>
    </>
  );
}

const useStyles = makeStyles(() => ({
  banner: {
    backgroundColor: BANNER_BACKGROUND,
  },
  content: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: Spacing.two,
    justifyContent: 'center',
    minHeight: BANNER_HEIGHT,
    paddingHorizontal: Spacing.three,
  },
  text: {
    color: BANNER_TEXT,
    flexShrink: 1,
    fontSize: 14,
    fontWeight: FontWeight.medium,
    lineHeight: 20,
  },
}));
