import { Icon, Text, useTheme } from '@rneui/themed';
import type { ReactNode } from 'react';
import { View } from 'react-native';

import { FontWeight, Spacing } from '@/constants/theme';
import { makeStyles } from '@/theme/make-styles';

type EmptyStateProps = {
  icon: string;
  title: string;
  message?: string;
  // E.g. a Retry button, kept outside the text read as one element
  children?: ReactNode;
};

export function EmptyState({ icon, title, message, children }: EmptyStateProps) {
  const { theme } = useTheme();
  const styles = useStyles();

  return (
    <View style={styles.container}>
      <View accessible accessibilityLabel={message ? `${title}. ${message}` : title} style={styles.text}>
        <View style={styles.circle}>
          <Icon color={theme.colors.primary} name={icon} size={48} type="material" />
        </View>
        <Text style={styles.title}>{title}</Text>
        {!!message && <Text style={styles.message}>{message}</Text>}
      </View>
      {children}
    </View>
  );
}

const useStyles = makeStyles((theme) => ({
  container: {
    alignItems: 'center',
    flexGrow: 1,
    gap: Spacing.two,
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.five,
  },
  text: {
    alignItems: 'center',
    gap: Spacing.two,
  },
  circle: {
    alignItems: 'center',
    backgroundColor: '#E5F1FA',
    borderRadius: 48,
    height: 96,
    justifyContent: 'center',
    marginBottom: Spacing.two,
    width: 96,
  },
  title: {
    color: theme.colors.text,
    fontSize: 18,
    fontWeight: FontWeight.bold,
    textAlign: 'center',
  },
  message: {
    color: theme.colors.textSecondary,
    fontSize: 15,
    textAlign: 'center',
  },
}));
