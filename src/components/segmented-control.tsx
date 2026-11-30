import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { Text, useTheme } from '@rneui/themed';
import { useState } from 'react';
import { type LayoutChangeEvent, Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';

import { FontWeight } from '@/constants/theme';
import { makeStyles } from '@/theme/make-styles';

type SegmentedOption<T extends string> = {
  value: T;
  label: string;
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
};

type SegmentedControlProps<T extends string> = {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel?: string;
};

const INSET = 4;
// Dark enough on the grey track to read easily (about 6:1)
const UNSELECTED_TEXT = '#575757';

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
}: SegmentedControlProps<T>) {
  const { theme } = useTheme();
  const styles = useStyles();
  const [trackWidth, setTrackWidth] = useState(0);
  const selectedIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );
  const segmentWidth = trackWidth > 0 ? (trackWidth - INSET * 2) / options.length : 0;

  const thumbStyle = useAnimatedStyle(() => ({
    width: segmentWidth,
    transform: [{ translateX: withTiming(selectedIndex * segmentWidth, { duration: 200 }) }],
  }));

  const handleLayout = (event: LayoutChangeEvent) => setTrackWidth(event.nativeEvent.layout.width);

  return (
    <View
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="radiogroup"
      style={styles.track}
      onLayout={handleLayout}
    >
      {segmentWidth > 0 && <Animated.View style={[styles.thumb, thumbStyle]} />}

      {options.map((option, index) => {
        const isSelected = index === selectedIndex;
        const color = isSelected ? theme.colors.white : UNSELECTED_TEXT;

        return (
          <Pressable
            key={option.value}
            accessibilityLabel={option.label}
            accessibilityRole="radio"
            accessibilityState={{ checked: isSelected }}
            style={styles.segment}
            onPress={() => onChange(option.value)}
          >
            {option.icon ? <MaterialCommunityIcons color={color} name={option.icon} size={20} /> : null}
            {/* Wraps rather than cutting the label at large text sizes */}
            <Text style={[styles.label, { color }]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = makeStyles((theme) => ({
  track: {
    backgroundColor: theme.colors.inputBackground,
    borderRadius: 26,
    flexDirection: 'row',
    minHeight: 48,
    padding: INSET,
  },
  thumb: {
    backgroundColor: theme.colors.primary,
    borderRadius: 22,
    bottom: INSET,
    elevation: 2,
    left: INSET,
    position: 'absolute',
    shadowColor: theme.colors.black,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.15,
    shadowRadius: 2,
    top: INSET,
  },
  segment: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    justifyContent: 'center',
    paddingHorizontal: 8,
    paddingVertical: 10,
  },
  // One weight for every option: a bolder selected label changed its width and looked out of step with the others.
  // The thumb and the white text show which is selected.
  label: {
    flexShrink: 1,
    fontSize: 15,
    fontWeight: FontWeight.medium,
    textAlign: 'center',
  },
}));
