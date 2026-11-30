import { Text, useTheme } from '@rneui/themed';
import { router, Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HeaderBar } from '@/components/header-bar';
import { HtmlContent } from '@/components/html-content';
import { ReadAloudButton } from '@/components/read-aloud-button';
import { FontWeight, Spacing } from '@/constants/theme';
import { makeStyles } from '@/theme/make-styles';
import { htmlToText, toSentences } from '@/utils/speech-text';

type HtmlDocumentScreenProps = {
  title: string;
  html: string | null | undefined;
  isLoading: boolean;
  notFoundText: string;
  readAloud?: boolean;
};

export function HtmlDocumentScreen({ title, html, isLoading, notFoundText, readAloud }: HtmlDocumentScreenProps) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <HeaderBar
        right={
          readAloud && html ? (
            <ReadAloudButton color={theme.colors.white} texts={toSentences(htmlToText(html))} />
          ) : undefined
        }
        title={title}
        onBack={() => router.back()}
      />
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: Spacing.three + insets.bottom }]}>
        {isLoading ? (
          <ActivityIndicator
            accessibilityLabel={t('common.loading')}
            color={theme.colors.primary}
            size="large"
            style={styles.loading}
          />
        ) : html ? (
          <HtmlContent html={html} />
        ) : (
          // Replaces the spinner, so screen readers hear that loading found nothing
          <Text accessibilityLiveRegion="polite" accessibilityRole="alert" style={styles.notFound}>
            {notFoundText}
          </Text>
        )}
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles((theme) => ({
  container: {
    backgroundColor: theme.colors.background,
    flex: 1,
  },
  content: {
    padding: Spacing.three,
  },
  loading: {
    marginTop: Spacing.five,
  },
  notFound: {
    color: theme.colors.textSecondary,
    fontSize: 16,
    fontWeight: FontWeight.medium,
    lineHeight: 24,
  },
}));
