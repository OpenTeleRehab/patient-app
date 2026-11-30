import { Text } from '@rneui/themed';
import { useEffect, useRef, useState } from 'react';
import {
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  View,
} from 'react-native';

import { FontWeight, Spacing } from '@/constants/theme';
import { makeStyles } from '@/theme/make-styles';

const ITEM_HEIGHT = 50;
const VISIBLE_ITEMS = 5;
const WHEEL_HEIGHT = ITEM_HEIGHT * VISIBLE_ITEMS;
// Empty space above the first and below the last number, so each one can scroll to the middle row
const PADDING = (WHEEL_HEIGHT - ITEM_HEIGHT) / 2;

type WheelPickerProps = {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  recommended?: number;
  recommendedLabel?: string;
  disabled?: boolean;
};

// A scroll wheel of numbers, the selected one in the middle row between two lines. Screen readers get one
// adjustable control instead ("Sets, 3"; swipe up / down), as scrolling a list of numbers is hard there.
export function WheelPicker({
  label,
  value,
  onChange,
  min = 0,
  max = 100,
  recommended,
  recommendedLabel,
  disabled,
}: WheelPickerProps) {
  const styles = useStyles();
  const hint = recommended && recommendedLabel ? recommendedLabel : undefined;
  const last = Math.max(max, value);
  const numbers = Array.from({ length: last - min + 1 }, (_, index) => min + index);
  const scrollRef = useRef<ScrollViewInstance>(null);
  // The index the wheel is at, so a value it reported itself isn't scrolled to again
  const wheelIndex = useRef(value - min);
  // Follows the scroll, so the number in the middle is highlighted while the wheel turns
  const [centerIndex, setCenterIndex] = useState(value - min);

  const indexAt = (event: NativeSyntheticEvent<NativeScrollEvent>) =>
    Math.min(Math.max(Math.round(event.nativeEvent.contentOffset.y / ITEM_HEIGHT), 0), last - min);

  const settle = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const index = indexAt(event);

    wheelIndex.current = index;
    setCenterIndex(index);
    if (min + index !== value) {
      onChange(min + index);
    }
  };

  // A value set from outside (a screen reader's swipe, saved results loading) turns the wheel to it
  useEffect(() => {
    const index = value - min;

    if (index !== wheelIndex.current) {
      wheelIndex.current = index;
      setCenterIndex(index);
      scrollRef.current?.scrollTo({ y: index * ITEM_HEIGHT, animated: true });
    }
  }, [value, min]);

  // Tapping a number picks it, so the wheel doesn't need a drag
  const pick = (index: number) => {
    wheelIndex.current = index;
    setCenterIndex(index);
    scrollRef.current?.scrollTo({ y: index * ITEM_HEIGHT, animated: true });
    if (min + index !== value) {
      onChange(min + index);
    }
  };

  const step = (by: number) => {
    const next = Math.min(Math.max(value + by, min), last);

    if (next !== value) {
      onChange(next);
    }
  };

  return (
    <View
      accessible
      accessibilityActions={disabled ? [] : [{ name: 'increment' }, { name: 'decrement' }]}
      accessibilityLabel={label}
      accessibilityRole="adjustable"
      accessibilityState={{ disabled: !!disabled }}
      accessibilityValue={{ min, max: last, now: value, text: hint ? `${value}, ${hint}` : String(value) }}
      style={styles.container}
      onAccessibilityAction={(event) => step(event.nativeEvent.actionName === 'increment' ? 1 : -1)}
    >
      <Text style={styles.label}>{label}</Text>
      <View style={styles.wheel}>
        <View pointerEvents="none" style={styles.selection} />
        <ScrollView
          ref={scrollRef}
          // Inside the screen's own vertical scroll: Android hands the gesture to the wheel only with this
          nestedScrollEnabled
          contentContainerStyle={styles.content}
          decelerationRate="fast"
          scrollEnabled={!disabled}
          scrollEventThrottle={16}
          showsVerticalScrollIndicator={false}
          snapToInterval={ITEM_HEIGHT}
          // `contentOffset` isn't applied reliably on Android: start at the value once the wheel has a size
          onLayout={() => scrollRef.current?.scrollTo({ y: (value - min) * ITEM_HEIGHT, animated: false })}
          onMomentumScrollEnd={settle}
          onScroll={(event) => setCenterIndex(indexAt(event))}
          // A slow drag can end without momentum; the momentum end corrects it when there is some
          onScrollEndDrag={settle}
        >
          {numbers.map((number, index) => (
            <Pressable
              key={number}
              disabled={disabled}
              // Screen readers adjust the whole wheel instead
              importantForAccessibility="no"
              style={styles.item}
              onPress={() => pick(index)}
            >
              <Text style={index === centerIndex ? styles.selectedText : styles.itemText}>{number}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
      {!!hint && <Text style={styles.hint}>{hint}</Text>}
    </View>
  );
}

const useStyles = makeStyles((theme) => ({
  container: {
    alignItems: 'center',
    gap: Spacing.two,
  },
  label: {
    color: theme.colors.text,
    fontSize: 16,
    fontWeight: FontWeight.bold,
  },
  wheel: {
    height: WHEEL_HEIGHT,
    overflow: 'hidden',
    width: 100,
  },
  content: {
    paddingVertical: PADDING,
  },
  selection: {
    borderColor: theme.colors.text,
    borderBottomWidth: StyleSheet.hairlineWidth * 2,
    borderTopWidth: StyleSheet.hairlineWidth * 2,
    height: ITEM_HEIGHT,
    left: 0,
    position: 'absolute',
    right: 0,
    top: PADDING,
  },
  item: {
    alignItems: 'center',
    height: ITEM_HEIGHT,
    justifyContent: 'center',
  },
  // Readable for low vision, while still lighter than the selected number (4.6:1 on white)
  itemText: {
    color: theme.colors.grey,
    fontSize: 18,
  },
  selectedText: {
    color: theme.colors.text,
    fontSize: 24,
    fontWeight: FontWeight.bold,
  },
  hint: {
    color: theme.colors.textSecondary,
    fontSize: 14,
    maxWidth: 140,
    textAlign: 'center',
  },
}));
