import { Button, useTheme } from '@rneui/themed';
import { useState } from 'react';
import { StyleSheet, type TextLayoutEvent, View } from 'react-native';

import { FontWeight, Spacing } from '@/constants/theme';

type DialogAction = {
  title: string;
  onPress: () => void;
};

type DialogButtonsProps = {
  confirm: DialogAction;
  // Omitted for an alert: the confirm button then takes the full width
  cancel?: DialogAction;
  // Fill of the confirm button and the cancel button's outline (non-text, so the brighter `errorAccent` red for danger)
  color?: string;
  // The cancel button's title, when `color` is too light for text (`error` for danger)
  textColor?: string;
};

export function DialogButtons({ cancel, color, confirm, textColor }: DialogButtonsProps) {
  const { theme } = useTheme();
  const fill = color ?? theme.colors.primary;
  const titles = `${confirm.title}\n${cancel?.title ?? ''}`;
  // Stacked once a title wraps side by side; kept for these titles, since stacked they fit and would switch back
  const [stackedFor, setStackedFor] = useState<string>();
  const isStacked = !!cancel && stackedFor === titles;

  const titleProps = {
    maxFontSizeMultiplier: 1.4,
    numberOfLines: 2,
    onTextLayout: (event: TextLayoutEvent) => {
      if (cancel && !isStacked && event.nativeEvent.lines.length > 1) {
        setStackedFor(titles);
      }
    },
  } as const;

  const buttonContainer = isStacked ? undefined : styles.button;

  const cancelButton = cancel ? (
    <Button
      buttonStyle={[styles.buttonInner, { borderColor: fill }]}
      containerStyle={buttonContainer}
      title={cancel.title}
      titleProps={titleProps}
      titleStyle={[styles.title, { color: textColor ?? fill }]}
      type="outline"
      onPress={cancel.onPress}
    />
  ) : null;

  const confirmButton = (
    <Button
      buttonStyle={[styles.buttonInner, styles.solid]}
      color={fill}
      containerStyle={buttonContainer}
      title={confirm.title}
      titleProps={titleProps}
      titleStyle={styles.title}
      onPress={confirm.onPress}
    />
  );

  // Stacked, the confirm button goes on top (Material's order for stacked dialog actions)
  return isStacked ? (
    <View style={styles.column}>
      {confirmButton}
      {cancelButton}
    </View>
  ) : (
    <View style={styles.row}>
      {cancelButton}
      {confirmButton}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: Spacing.three,
  },
  column: {
    gap: Spacing.two,
  },
  button: {
    flex: 1,
  },
  // Replaces the theme's buttonStyle rather than merging with it, so its radius and border are repeated here
  buttonInner: {
    borderRadius: 8,
    borderWidth: 2,
    minHeight: 48,
    paddingHorizontal: Spacing.two,
  },
  // The fill shows through, so it's as tall as the outlined cancel beside it
  solid: {
    borderColor: 'transparent',
  },
  title: {
    flexShrink: 1,
    fontWeight: FontWeight.semibold,
    textAlign: 'center',
  },
});
