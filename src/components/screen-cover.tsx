import { useEffect, useSyncExternalStore } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

let holders = 0;
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
};

const isCovered = () => holders > 0;

// Hides every screen behind black while `active`. For the media viewer's turns: on Android the rotation shows the app's
// window before the modal's has redrawn the new way, so the screen behind flashed through
export function useScreenCover(active: boolean) {
  useEffect(() => {
    if (!active) {
      return;
    }

    holders += 1;
    listeners.forEach((listener) => listener());

    return () => {
      holders -= 1;
      listeners.forEach((listener) => listener());
    };
  }, [active]);
}

export function ScreenCover() {
  const isActive = useSyncExternalStore(subscribe, isCovered);
  const { width, height } = useWindowDimensions();
  // A square of the longer side: it covers the window in either orientation, before the views get the new size
  const side = Math.max(width, height);

  return isActive ? (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.cover, { height: side, width: side }]}
    />
  ) : null;
}

const styles = StyleSheet.create({
  cover: {
    backgroundColor: '#000000',
    left: 0,
    pointerEvents: 'none',
    position: 'absolute',
    top: 0,
  },
});
