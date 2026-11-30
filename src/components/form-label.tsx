import { Text } from '@rneui/themed';
import type { PropsWithChildren } from 'react';

import { FontWeight } from '@/constants/theme';
import { makeStyles } from '@/theme/make-styles';

type FormLabelProps = PropsWithChildren<{
  centered?: boolean;
  bold?: boolean;
  // A screen's title (the PIN screens): read as a heading
  heading?: boolean;
  // When the field below carries the same text as its label, so it isn't read twice
  hiddenFromScreenReaders?: boolean;
}>;

export function FormLabel({ centered, bold = true, heading, hiddenFromScreenReaders, children }: FormLabelProps) {
  const styles = useStyles();

  return (
    <Text
      accessibilityElementsHidden={hiddenFromScreenReaders}
      accessibilityRole={heading ? 'header' : undefined}
      importantForAccessibility={hiddenFromScreenReaders ? 'no-hide-descendants' : undefined}
      style={[styles.label, bold && styles.bold, centered && styles.centered]}
    >
      {children}
    </Text>
  );
}

const useStyles = makeStyles((theme) => ({
  label: {
    color: theme.colors.text,
    fontSize: 14,
    fontWeight: FontWeight.medium,
    marginBottom: 8,
  },
  bold: {
    fontWeight: FontWeight.bold,
  },
  centered: {
    textAlign: 'center',
  },
}));
