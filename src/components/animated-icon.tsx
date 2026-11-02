import { Image } from 'expo-image';
import * as SplashScreen from 'expo-splash-screen';
import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import Animated, { Easing, Keyframe } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

const DURATION = 600;

// Must match the expo-splash-screen config in app.json, so the native splash hands over without a jump
const SPLASH_BACKGROUND = '#0077C8';
// splash-icon.png (the white logo) is 612×164. Android 12+ shows the splash image inside a 192 dp circle and crops the
// rest: at 180 dp wide the logo's corners stay inside it (200 cut off its ends, unlike this overlay)
const SPLASH_IMAGE_WIDTH = 180;
const SPLASH_IMAGE_HEIGHT = Math.round((SPLASH_IMAGE_WIDTH * 164) / 612);
// hi-logo.png is 640×806; the old app's splash drew it 40×50 at the bottom
const HI_LOGO_WIDTH = 40;
const HI_LOGO_HEIGHT = 50;
const HI_LOGO_MARGIN = 10;

// Hides the native splash once a view laid out now has been painted: `onLayout` comes before the frame is drawn,
// and hiding right away showed a black frame between the two splashes
let nativeSplashHidden: Promise<void> | undefined;
const hideNativeSplash = () => {
  nativeSplashHidden ??= new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  ).then(() => SplashScreen.hideAsync().catch(() => undefined));

  return nativeSplashHidden;
};

// The native splash can only show a still image, so start-up waits show this instead: the same blue and logo in
// the same place, plus a spinner
export function SplashView({ onLayout }: { onLayout?: () => void }) {
  return (
    <View
      style={styles.splashOverlay}
      onLayout={() => {
        hideNativeSplash();
        onLayout?.();
      }}
    >
      <SplashContent />
    </View>
  );
}

// The logo stays exactly where the native splash centres it; the spinner sits below it without moving it. The
// Humanity & Inclusion logo matches the iOS launch screen's (plugins/with-ios-splash-hi-logo.js); Android's native
// splash has no place for it, so there it appears with this view
function SplashContent() {
  const insets = useSafeAreaInsets();

  return (
    <>
      <View style={styles.image}>
        <Image source={require('@/assets/images/splash-icon.png')} style={styles.image} />
        <ActivityIndicator accessibilityRole="progressbar" color="#FFFFFF" size="large" style={styles.spinner} />
      </View>
      <Image
        contentFit="contain"
        source={require('@/assets/images/hi-logo.png')}
        style={[styles.hiLogo, { bottom: insets.bottom + HI_LOGO_MARGIN }]}
      />
    </>
  );
}

export function AnimatedSplashOverlay() {
  const [animate, setAnimate] = useState(false);
  const [visible, setVisible] = useState(true);

  if (!visible) return null;

  const splashKeyframe = new Keyframe({
    0: {
      transform: [{ scale: 1 }],
      opacity: 1,
    },
    20: {
      opacity: 1,
    },
    70: {
      opacity: 0,
      easing: Easing.elastic(0.7),
    },
    100: {
      opacity: 0,
      transform: [{ scale: 1 }],
      easing: Easing.elastic(0.7),
    },
  });

  return animate ? (
    <Animated.View
      entering={splashKeyframe.duration(DURATION).withCallback((finished) => {
        'worklet';
        if (finished) {
          scheduleOnRN(setVisible, false);
        }
      })}
      style={styles.splashOverlay}
    >
      <SplashContent />
    </Animated.View>
  ) : (
    <SplashView
      onLayout={() => {
        hideNativeSplash().then(() => setAnimate(true));
      }}
    />
  );
}

const styles = StyleSheet.create({
  hiLogo: {
    height: HI_LOGO_HEIGHT,
    position: 'absolute',
    width: HI_LOGO_WIDTH,
  },
  image: {
    width: SPLASH_IMAGE_WIDTH,
    height: SPLASH_IMAGE_HEIGHT,
  },
  spinner: {
    left: 0,
    position: 'absolute',
    right: 0,
    top: SPLASH_IMAGE_HEIGHT + 32,
  },
  splashOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: SPLASH_BACKGROUND,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
  },
});
