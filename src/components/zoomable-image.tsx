import { Image, type ImageSource } from 'expo-image';
import { StyleSheet } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

const MAX_SCALE = 3;
const DOUBLE_TAP_SCALE = 2;

type ZoomableImageProps = {
  source: ImageSource;
  accessibilityLabel?: string;
  // Lets the parent stop swiping between images while this one is zoomed
  onZoomChange?: (isZoomed: boolean) => void;
};

// Uses Gesture Handler's builder API, as @gorhom/bottom-sheet does
export function ZoomableImage({ source, accessibilityLabel, onZoomChange }: ZoomableImageProps) {
  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const savedX = useSharedValue(0);
  const savedY = useSharedValue(0);

  const reportZoom = (isZoomed: boolean) => onZoomChange?.(isZoomed);

  const pinch = Gesture.Pinch()
    .onUpdate((event) => {
      scale.value = Math.min(Math.max(savedScale.value * event.scale, 1), MAX_SCALE);
    })
    .onEnd(() => {
      savedScale.value = scale.value;
      if (scale.value <= 1) {
        translateX.value = withTiming(0);
        translateY.value = withTiming(0);
        savedX.value = 0;
        savedY.value = 0;
      }
    })
    .runOnJS(true)
    .onFinalize(() => reportZoom(savedScale.value > 1));

  // Only moves a zoomed image. Not zoomed, it fails at once so the list underneath gets the swipe to the next
  // image: a pan that activates (any drag) took the touch from the list, and swiping did nothing.
  const pan = Gesture.Pan()
    .averageTouches(true)
    .manualActivation(true)
    .onTouchesMove((_event, state) => {
      if (savedScale.value > 1) {
        state.activate();
      } else {
        state.fail();
      }
    })
    .onUpdate((event) => {
      if (savedScale.value > 1) {
        translateX.value = savedX.value + event.translationX;
        translateY.value = savedY.value + event.translationY;
      }
    })
    .onEnd(() => {
      savedX.value = translateX.value;
      savedY.value = translateY.value;
    });

  // Zooms in as well as out, so zooming doesn't need two fingers (pinch)
  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd(() => {
      const next = savedScale.value > 1 ? 1 : DOUBLE_TAP_SCALE;

      scale.value = withTiming(next);
      translateX.value = withTiming(0);
      translateY.value = withTiming(0);
      savedScale.value = next;
      savedX.value = 0;
      savedY.value = 0;
    })
    .runOnJS(true)
    .onFinalize(() => reportZoom(savedScale.value > 1));

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }, { translateY: translateY.value }, { scale: scale.value }],
  }));

  return (
    <GestureDetector gesture={Gesture.Simultaneous(pinch, pan, doubleTap)}>
      <Animated.View style={[styles.fill, animatedStyle]}>
        <Image
          accessibilityLabel={accessibilityLabel}
          accessibilityRole="image"
          accessible={!!accessibilityLabel}
          contentFit="contain"
          source={source}
          style={styles.fill}
        />
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
    width: '100%',
  },
});
