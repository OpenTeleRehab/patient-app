import { Button, Dialog, Icon, Text, useTheme } from '@rneui/themed';
import { Image } from 'expo-image';
import { router, Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { HeaderBar } from '@/components/header-bar';
import { FontWeight, Spacing } from '@/constants/theme';
import { selectAchievements } from '@/store/achievement-slice';
import { useGetAchievementsQuery } from '@/store/api/achievement-api';
import { getApiRequest } from '@/store/api/base-query';
import { useAppSelector } from '@/store/hooks';
import { makeStyles } from '@/theme/make-styles';
import type { Achievement } from '@/types/achievement';

// Capped: the streak can run past the goal of a lower badge
const progressText = (achievement: Achievement) =>
  `${Math.min(achievement.init_streak_number, achievement.max_streak_number)} / ${achievement.max_streak_number}`;

export default function AchievementsScreen() {
  const { t } = useTranslation();
  const styles = useStyles();
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { currentData, isFetching, refetch } = useGetAchievementsQuery();
  const saved = useAppSelector(selectAchievements);
  const achievements = currentData ?? saved;
  // Badge images are served by the patient API, without a login
  const iconBaseUrl = useAppSelector((state) => getApiRequest('patient', state).baseUrl);
  const [selected, setSelected] = useState<Achievement>();

  useFocusEffect(
    useCallback(() => {
      refetch();
    }, [refetch]),
  );

  const iconUri = (achievement: Achievement) => (iconBaseUrl ? iconBaseUrl + achievement.icon : undefined);

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <HeaderBar title={t('common.achievement')} onBack={() => router.back()} />
      {isFetching && !achievements.length ? (
        <ActivityIndicator
          accessibilityLabel={t('common.loading')}
          color={theme.colors.primary}
          size="large"
          style={styles.loading}
        />
      ) : (
        <FlatList
          // The last badge scrolls clear of the home indicator / navigation bar
          contentContainerStyle={{ paddingBottom: insets.bottom }}
          data={achievements}
          ItemSeparatorComponent={Separator}
          keyExtractor={(achievement) => achievement.title}
          renderItem={({ item }) => (
            <Pressable
              accessibilityLabel={[t(item.title), t(item.subtitle), !item.obtained && progressText(item)]
                .filter(Boolean)
                .join(', ')}
              accessibilityRole="button"
              accessibilityState={{ checked: item.obtained }}
              style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
              onPress={() => setSelected(item)}
            >
              <Image
                contentFit="contain"
                source={{ uri: iconUri(item) }}
                style={[styles.badge, !item.obtained && styles.notObtained]}
              />
              <View style={styles.text}>
                <Text style={styles.title}>{t(item.title)}</Text>
                <Text style={styles.subtitle}>{t(item.subtitle)}</Text>
              </View>
              {item.obtained ? (
                <Icon color={theme.colors.success} name="check-circle" type="material" />
              ) : (
                <Text style={styles.progress}>{progressText(item)}</Text>
              )}
              <Icon color={theme.colors.textSecondary} name="chevron-right" type="material" />
            </Pressable>
          )}
        />
      )}

      <Dialog isVisible={!!selected} onBackdropPress={() => setSelected(undefined)}>
        {selected ? (
          <View style={styles.dialog}>
            <Image
              contentFit="contain"
              source={{ uri: iconUri(selected) }}
              style={[styles.largeBadge, !selected.obtained && styles.notObtained]}
            />
            {!selected.obtained && <Text style={styles.dialogProgress}>{progressText(selected)}</Text>}
            <Text accessibilityRole="header" style={styles.dialogTitle}>
              {t(selected.title)}
            </Text>
            <View style={styles.dialogSubtitle}>
              <Text style={styles.subtitleCentered}>{t(selected.subtitle)}</Text>
              {selected.obtained ? <Icon color={theme.colors.success} name="check-circle" type="material" /> : null}
            </View>
            <Button title={t('common.close')} onPress={() => setSelected(undefined)} />
          </View>
        ) : null}
      </Dialog>
    </View>
  );
}

const Separator = () => {
  const styles = useStyles();

  return <View style={styles.separator} />;
};

const useStyles = makeStyles((theme) => ({
  container: {
    backgroundColor: theme.colors.white,
    flex: 1,
  },
  loading: {
    marginTop: Spacing.five,
  },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + Spacing.one,
  },
  rowPressed: {
    backgroundColor: theme.colors.fieldBackground,
  },
  badge: {
    height: 62,
    width: 62,
  },
  // Only the badge fades; the text stays readable
  notObtained: {
    opacity: 0.3,
  },
  text: {
    flex: 1,
    gap: Spacing.half,
  },
  title: {
    color: theme.colors.text,
    fontSize: 16,
    fontWeight: FontWeight.bold,
  },
  subtitle: {
    color: theme.colors.textSecondary,
  },
  progress: {
    color: theme.colors.textSecondary,
    fontWeight: FontWeight.bold,
  },
  separator: {
    backgroundColor: theme.colors.inputBackground,
    height: 1,
    marginLeft: Spacing.three + 62 + Spacing.three,
  },
  dialog: {
    alignItems: 'center',
    gap: Spacing.three,
  },
  largeBadge: {
    height: 150,
    width: 150,
  },
  dialogProgress: {
    color: theme.colors.text,
    fontSize: 16,
    fontWeight: FontWeight.bold,
  },
  dialogTitle: {
    color: theme.colors.text,
    fontSize: 18,
    fontWeight: FontWeight.bold,
    textAlign: 'center',
  },
  dialogSubtitle: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: Spacing.two,
    justifyContent: 'center',
  },
  subtitleCentered: {
    color: theme.colors.text,
    flexShrink: 1,
    textAlign: 'center',
  },
}));
