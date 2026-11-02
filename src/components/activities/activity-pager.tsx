import { Icon } from '@rneui/themed';
import { Pressable, type StyleProp, View, type ViewStyle } from 'react-native';
import Animated, { type SharedValue, useAnimatedStyle } from 'react-native-reanimated';

import { Spacing } from '@/constants/theme';
import { makeStyles } from '@/theme/make-styles';

// Orange darkened to read on the grey background
const CURRENT_COLOR = '#B85C00';

type ActivityPagerProps = {
  done: boolean[];
  // Fill of a done bar not shown, instead of the light blue
  doneColor?: string;
  // The arrow over the current bar
  showMarker?: boolean;
  // In cards: 1.5 is halfway between the second and third card
  progress: SharedValue<number>;
  onSelect: (position: number) => void;
  style?: StyleProp<ViewStyle>;
};

// The highlight follows the scroll position on the UI thread so it stays smooth while swiping. Hidden from screen
// readers, which read the cards themselves.
export function ActivityPager({ done, doneColor, showMarker = true, progress, onSelect, style }: ActivityPagerProps) {
  const styles = useStyles();

  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.pager, style]}>
      {done.map((isDone, position) => (
        <PagerItem
          // A bar stands for the n-th card of the day, so its position is its identity
          key={position}
          doneColor={doneColor}
          isDone={isDone}
          position={position}
          progress={progress}
          showMarker={showMarker}
          onPress={() => onSelect(position)}
        />
      ))}
    </View>
  );
}

function PagerItem({
  position,
  isDone,
  doneColor,
  showMarker,
  progress,
  onPress,
}: {
  position: number;
  isDone: boolean;
  doneColor?: string;
  showMarker: boolean;
  progress: SharedValue<number>;
  onPress: () => void;
}) {
  const styles = useStyles();
  const current = useAnimatedStyle(() => ({
    opacity: Math.max(0, 1 - Math.abs(progress.value - position)),
  }));

  return (
    <Pressable
      // Without the marker the bar alone is too thin to tap
      hitSlop={showMarker ? undefined : { top: 16, bottom: 8 }}
      style={styles.item}
      onPress={onPress}
    >
      {showMarker ? (
        <Animated.View style={[styles.marker, current]}>
          <Icon color={CURRENT_COLOR} name="arrow-drop-down" size={24} type="material" />
        </Animated.View>
      ) : null}
      <View>
        <View
          style={[
            styles.bar,
            isDone && styles.barDone,
            isDone && !!doneColor && { backgroundColor: doneColor, borderColor: doneColor },
          ]}
        />
        <Animated.View
          style={[styles.bar, styles.overlay, isDone ? styles.barCurrentDone : styles.barCurrent, current]}
        />
      </View>
    </Pressable>
  );
}

const useStyles = makeStyles((theme) => ({
  pager: {
    flexDirection: 'row',
    gap: 4,
    justifyContent: 'center',
    paddingBottom: Spacing.three,
    paddingHorizontal: Spacing.four,
  },
  // Tall enough to tap (marker + bar + padding)
  item: {
    flex: 1,
    maxWidth: 48,
    paddingBottom: Spacing.two,
  },
  marker: {
    alignItems: 'center',
    height: 20,
    justifyContent: 'flex-end',
  },
  bar: {
    backgroundColor: theme.colors.white,
    borderColor: theme.colors.fieldBorder,
    borderRadius: 3,
    borderWidth: 1.5,
    height: 6,
  },
  barDone: {
    backgroundColor: '#8CC2E8',
    borderColor: '#8CC2E8',
  },
  overlay: {
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },

  barCurrent: {
    borderColor: theme.colors.primary,
    borderWidth: 2,
  },
  barCurrentDone: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
}));
