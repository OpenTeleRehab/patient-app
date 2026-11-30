import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import type { ErrorBoundaryProps } from 'expo-router';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BrandColors, FontWeight, Spacing } from '@/constants/theme';
import { reportError } from '@/errors/report-error';

// Shown instead of a screen that crashed while rendering. It sits outside the app's providers (store, theme),
// so it only uses i18next (registered globally) and plain components.
export function ErrorScreen({ error, retry }: ErrorBoundaryProps) {
  const { t } = useTranslation();

  useEffect(() => {
    reportError(error, { source: 'error-boundary' });
  }, [error]);

  return (
    <SafeAreaView style={styles.container}>
      <MaterialIcons
        accessibilityElementsHidden
        color={BrandColors.dangerAccent}
        importantForAccessibility="no"
        name="error-outline"
        size={64}
      />
      <Text accessibilityRole="header" maxFontSizeMultiplier={1.4} style={styles.title}>
        {t('error.message.generic')}
      </Text>
      {__DEV__ ? (
        <Text maxFontSizeMultiplier={1.4} style={styles.details}>
          {error.message}
        </Text>
      ) : null}
      <Pressable accessibilityRole="button" style={styles.button} onPress={retry}>
        <Text maxFontSizeMultiplier={1.4} style={styles.buttonText}>
          {t('common.retry')}
        </Text>
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    backgroundColor: BrandColors.white,
    flex: 1,
    gap: Spacing.three,
    justifyContent: 'center',
    padding: Spacing.four,
  },
  title: {
    color: BrandColors.text,
    fontSize: 22,
    fontWeight: FontWeight.semibold,
    lineHeight: 30,
    textAlign: 'center',
  },
  details: {
    color: BrandColors.textSecondary,
    fontFamily: Platform.select({ ios: 'ui-monospace', default: 'monospace' }),
    fontSize: 12,
    textAlign: 'center',
  },
  button: {
    backgroundColor: BrandColors.primary,
    borderRadius: 8,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
  },
  buttonText: {
    color: BrandColors.white,
    fontSize: 16,
    fontWeight: FontWeight.medium,
    lineHeight: 24,
  },
});
