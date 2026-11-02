import Feather from '@expo/vector-icons/Feather';
import { Text, useTheme } from '@rneui/themed';
import { type ComponentProps, type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FontWeight, Spacing } from '@/constants/theme';
import { makeStyles } from '@/theme/make-styles';

type HeaderBarProps = {
  title?: string;
  // Drawn before the title, e.g. a chat contact's avatar
  titleImage?: ReactNode;
  // Under a titleImage title, e.g. whether the contact is online
  subtitle?: string;
  onBack?: () => void;
  left?: ReactNode;
  action?: HeaderAction;
  right?: ReactNode;
};

export type HeaderAction = {
  label: string;
  onPress: () => void;
  icon?: ComponentProps<typeof Feather>['name'];
  disabled?: boolean;
};

// The title is centred across the whole bar, so it keeps this far from the back button and the action
const MIN_TITLE_INSET = 50;

export function HeaderBar({ title, titleImage, subtitle, onBack, left, action, right }: HeaderBarProps) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  // Width of the action, so a long (translated) label never runs into the title
  const [actionWidth, setActionWidth] = useState(0);
  const titleInset = Math.max(MIN_TITLE_INSET, actionWidth + Spacing.three);
  const hasContactTitle = !!titleImage;

  return (
    // The blue runs under the status bar and to the edges; the content keeps clear of the notch and rounded
    // corners (the sides only matter in landscape)
    <View style={[styles.container, { paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }]}>
      <View style={styles.bar}>
        {title && !hasContactTitle ? (
          <View pointerEvents="none" style={[styles.center, { paddingHorizontal: titleInset }]}>
            {/* Two lines still fit the 64 px bar at the 1.4 font scale, so long titles aren't cut at one */}
            <Text accessibilityRole="header" numberOfLines={2} style={styles.title}>
              {title}
            </Text>
          </View>
        ) : null}
        <View style={styles.side}>
          {left}
          {onBack ? (
            <Pressable
              accessibilityLabel={t('common.back')}
              accessibilityRole="button"
              hitSlop={8}
              style={styles.back}
              onPress={onBack}
            >
              <Feather color={theme.colors.white} name="chevron-left" size={28} />
            </Pressable>
          ) : null}
        </View>
        {/* Next to the back button rather than centred, as chat apps do: the avatar leads the row */}
        {title && hasContactTitle ? (
          <View
            accessible
            accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
            accessibilityRole="header"
            style={styles.titleRow}
          >
            {titleImage}
            <View style={styles.titleText}>
              {/* Two lines still fit the 64 px bar at the 1.4 font scale, so long titles aren't cut at one; with a
                  subtitle only one does */}
              <Text numberOfLines={subtitle ? 1 : 2} style={[styles.title, styles.titleStart]}>
                {title}
              </Text>
              {subtitle ? (
                <Text numberOfLines={1} style={styles.subtitle}>
                  {subtitle}
                </Text>
              ) : null}
            </View>
          </View>
        ) : null}
        <View style={[styles.side, styles.right]} onLayout={(event) => setActionWidth(event.nativeEvent.layout.width)}>
          {right}
          {action ? (
            <Pressable
              accessibilityLabel={action.label}
              accessibilityRole="button"
              accessibilityState={{ disabled: !!action.disabled }}
              disabled={action.disabled}
              hitSlop={8}
              style={({ pressed }) => [
                styles.action,
                pressed && styles.actionPressed,
                action.disabled && styles.actionDisabled,
              ]}
              onPress={action.onPress}
            >
              {action.icon ? <Feather color={theme.colors.white} name={action.icon} size={16} /> : null}
              <Text numberOfLines={1} style={styles.actionLabel}>
                {action.label}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

const useStyles = makeStyles((theme) => ({
  container: {
    backgroundColor: theme.colors.primary,
  },
  bar: {
    alignItems: 'center',
    flexDirection: 'row',
    height: 64,
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.two + Spacing.half,
  },
  center: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    color: theme.colors.white,
    fontSize: 18,
    textAlign: 'center',
  },
  titleRow: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    gap: Spacing.two,
    marginHorizontal: Spacing.two,
  },
  titleText: {
    flexShrink: 1,
  },
  titleStart: {
    textAlign: 'left',
  },
  subtitle: {
    color: theme.colors.white,
    fontSize: 13,
  },
  side: {
    zIndex: 1,
  },
  right: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: Spacing.two,
    justifyContent: 'flex-end',
  },
  back: {
    marginLeft: -4,
    padding: 4,
  },
  // 36 tall, 44 with the hitSlop
  action: {
    alignItems: 'center',
    borderColor: theme.colors.white,
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: 'row',
    gap: Spacing.one + Spacing.half,
    maxWidth: 160,
    minHeight: 36,
    paddingHorizontal: Spacing.two + Spacing.half,
  },
  actionPressed: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
  },
  actionDisabled: {
    opacity: 0.5,
  },
  // Medium rather than bold, so it doesn't compete with the title
  actionLabel: {
    color: theme.colors.white,
    flexShrink: 1,
    fontWeight: FontWeight.medium,
  },
}));
