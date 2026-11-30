import { Icon, Text, useTheme } from '@rneui/themed';
import { useState } from 'react';
import { type LayoutChangeEvent, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';

import { FontWeight, Spacing } from '@/constants/theme';
import { makeStyles } from '@/theme/make-styles';

type TabOption<T extends string> = {
  value: T;
  label: string;
  // Material icon name
  icon?: string;
  // A badge when above 0, e.g. requests waiting for an answer
  count?: number;
};

type TabSwitcherProps<T extends string> = {
  options: TabOption<T>[];
  value: T;
  onChange: (value: T) => void;
};

const INDICATOR_HEIGHT = 3;

// Tabs over a list (as opposed to `SegmentedControl`, a choice inside a form): equal columns, the selected one in blue
// with a sliding underline, a count badge for what needs attention
export function TabSwitcher<T extends string>({ options, value, onChange }: TabSwitcherProps<T>) {
  const { theme } = useTheme();
  const styles = useStyles();
  const [layouts, setLayouts] = useState<Record<string, { x: number; width: number }>>({});
  const selectedIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );
  const selectedLayout = layouts[options[selectedIndex]?.value ?? ''];
  const indicatorX = selectedLayout?.x ?? 0;
  const indicatorWidth = selectedLayout?.width ?? 0;

  const indicatorStyle = useAnimatedStyle(() => ({
    width: withTiming(indicatorWidth, { duration: 200 }),
    transform: [{ translateX: withTiming(indicatorX, { duration: 200 }) }],
  }));

  const handleTabLayout = (tab: string) => (event: LayoutChangeEvent) => {
    const { x, width } = event.nativeEvent.layout;

    setLayouts((current) => ({ ...current, [tab]: { x, width } }));
  };

  return (
    <View accessibilityRole="tablist" style={styles.bar}>
      {options.map((option, index) => {
        const isSelected = index === selectedIndex;
        const color = isSelected ? theme.colors.primary : theme.colors.grey;
        const count = option.count ?? 0;

        return (
          <Pressable
            key={option.value}
            // The badge's number is read with the name, once
            accessibilityLabel={count > 0 ? `${option.label}, ${count}` : option.label}
            accessibilityRole="tab"
            accessibilityState={{ selected: isSelected }}
            android_ripple={{ color: theme.colors.inputBackground }}
            style={styles.tab}
            onLayout={handleTabLayout(option.value)}
            onPress={() => onChange(option.value)}
          >
            {/* Icon and badge on top, so the label has the tab's whole width */}
            <View style={styles.top}>
              {option.icon ? <Icon color={color} name={option.icon} size={22} type="material" /> : null}
              {count > 0 ? (
                <View style={styles.badge}>
                  <Text maxFontSizeMultiplier={1.2} style={styles.badgeText}>
                    {count > 99 ? '99+' : count}
                  </Text>
                </View>
              ) : null}
            </View>
            {/* One line: two-line names made the tabs uneven. Shrunk only as far as the tab's width needs */}
            <Text adjustsFontSizeToFit minimumFontScale={0.8} numberOfLines={1} style={[styles.label, { color }]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
      {indicatorWidth > 0 ? <Animated.View style={[styles.indicator, indicatorStyle]} /> : null}
    </View>
  );
}

const useStyles = makeStyles((theme) => ({
  bar: {
    backgroundColor: theme.colors.white,
    borderBottomColor: theme.colors.inputBackground,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
  },
  tab: {
    alignItems: 'center',
    flex: 1,
    gap: Spacing.half,
    justifyContent: 'center',
    minHeight: 56,
    paddingBottom: Spacing.two + INDICATOR_HEIGHT,
    // Narrow, so a long name in half the width needs little or no shrinking
    paddingHorizontal: Spacing.one,
    paddingTop: Spacing.two,
  },
  top: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: Spacing.one,
    minHeight: 22,
  },
  // One weight for every tab, as in SegmentedControl: colour and the underline show which is selected
  // Stretched to the tab's width, which any shrinking fits the text to
  label: {
    alignSelf: 'stretch',
    fontSize: 15,
    fontWeight: FontWeight.semibold,
    textAlign: 'center',
  },
  // White on the brighter red is 4.6:1; the number says it, not the colour
  badge: {
    alignItems: 'center',
    backgroundColor: theme.colors.errorAccent,
    borderRadius: 999,
    justifyContent: 'center',
    minWidth: 22,
    paddingHorizontal: Spacing.one + Spacing.half,
    paddingVertical: Spacing.half,
  },
  badgeText: {
    color: theme.colors.white,
    fontSize: 12,
    fontWeight: FontWeight.bold,
  },
  indicator: {
    backgroundColor: theme.colors.primary,
    borderTopLeftRadius: INDICATOR_HEIGHT,
    borderTopRightRadius: INDICATOR_HEIGHT,
    bottom: 0,
    height: INDICATOR_HEIGHT,
    left: 0,
    position: 'absolute',
  },
}));
