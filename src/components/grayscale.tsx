import type { ReactNode } from 'react';
import { Platform, type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';

type GrayscaleProps = {
  enabled: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
};

// Android uses the `filter` style; iOS only supports `filter: grayscale` behind a React Native feature flag, so
// there a grey layer with the `saturation` blend mode takes the colour out, kept to this view by `isolation`
export function Grayscale({ enabled, style, children }: GrayscaleProps) {
  if (!enabled) {
    return <View style={style}>{children}</View>;
  }

  if (Platform.OS === 'ios') {
    return (
      <View style={[style, styles.isolated]}>
        {children}
        <View pointerEvents="none" style={styles.desaturate} />
      </View>
    );
  }

  return <View style={[style, styles.filtered]}>{children}</View>;
}

const styles = StyleSheet.create({
  isolated: {
    isolation: 'isolate',
  },
  desaturate: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#808080',
    mixBlendMode: 'saturation',
  },
  filtered: {
    filter: [{ grayscale: 1 }],
  },
});
