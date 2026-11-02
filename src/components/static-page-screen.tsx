import { Text, useTheme } from '@rneui/themed';
import Constants from 'expo-constants';
import { Image } from 'expo-image';
import { router, Stack } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HeaderBar } from '@/components/header-bar';
import { HtmlContent } from '@/components/html-content';
import { ReadAloudButton } from '@/components/read-aloud-button';
import { FontWeight, Spacing } from '@/constants/theme';
import { getApiRequest } from '@/store/api/base-query';
import { useAppSelector } from '@/store/hooks';
import { makeStyles } from '@/theme/make-styles';
import type { StaticPage } from '@/types/static-page';
import { htmlToText, toSentences } from '@/utils/speech-text';

type StaticPageScreenProps = {
  title: string;
  page: StaticPage | null | undefined;
  isLoading: boolean;
  showAppVersion?: boolean;
};

const IMAGE_HEIGHT = 300;

export function StaticPageScreen({ title, page, isLoading, showAppVersion }: StaticPageScreenProps) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const fileBaseUrl = useAppSelector((state) => getApiRequest('globalAdmin', state).baseUrl);
  const appVersion = showAppVersion ? `${t('app.version')} ${Constants.expoConfig?.version ?? ''}` : undefined;

  const speech = page
    ? [page.title, ...toSentences(htmlToText(page.content)), ...(appVersion ? [appVersion] : [])]
    : undefined;

  let body: ReactNode;

  if (isLoading) {
    body = (
      <ActivityIndicator
        accessibilityLabel={t('common.loading')}
        color={theme.colors.primary}
        size="large"
        style={styles.loading}
      />
    );
  } else if (page) {
    const background = page.background_color || undefined;
    const textColor = page.text_color || undefined;
    const imageUrl = page.file && fileBaseUrl ? `${fileBaseUrl}/file/${page.file.id}` : undefined;

    body = (
      <>
        {imageUrl ? (
          <View>
            <Image
              accessibilityIgnoresInvertColors
              contentFit="cover"
              source={{ uri: imageUrl }}
              style={styles.image}
            />
            <View style={styles.imageTitleBar}>
              <Text accessibilityRole="header" style={styles.imageTitle}>
                {page.title}
              </Text>
            </View>
          </View>
        ) : (
          <Text
            accessibilityRole="header"
            style={[styles.title, { backgroundColor: background, color: textColor ?? theme.colors.text }]}
          >
            {page.title}
          </Text>
        )}
        <View style={[styles.content, { backgroundColor: background, paddingBottom: Spacing.five + insets.bottom }]}>
          <HtmlContent html={page.content} textColor={textColor} />
          {appVersion ? (
            <Text style={[styles.version, { color: textColor ?? theme.colors.text }]}>{appVersion}</Text>
          ) : null}
        </View>
      </>
    );
  }

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <HeaderBar
        right={speech && !isLoading ? <ReadAloudButton color={theme.colors.white} texts={speech} /> : undefined}
        title={title}
        onBack={() => router.back()}
      />
      <ScrollView contentContainerStyle={styles.scroll}>{body}</ScrollView>
    </View>
  );
}

const useStyles = makeStyles((theme) => ({
  container: {
    backgroundColor: theme.colors.white,
    flex: 1,
  },
  scroll: {
    flexGrow: 1,
  },
  loading: {
    marginTop: Spacing.five,
  },
  image: {
    height: IMAGE_HEIGHT,
    width: '100%',
  },
  // A dark strip behind the white title, so it stays readable on light photos (5.7:1 even over white)
  imageTitleBar: {
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    bottom: 0,
    left: 0,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    position: 'absolute',
    right: 0,
  },
  imageTitle: {
    color: theme.colors.white,
    fontSize: 18,
  },
  title: {
    fontSize: 18,
    padding: Spacing.three,
  },
  content: {
    flexGrow: 1,
    padding: Spacing.three,
  },
  version: {
    fontSize: 16,
    fontWeight: FontWeight.bold,
    marginTop: Spacing.four,
    textAlign: 'center',
  },
}));
