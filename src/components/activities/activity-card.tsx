import { type Colors, Icon, Text, useTheme } from '@rneui/themed';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Grayscale } from '@/components/grayscale';
import { FontWeight, Spacing } from '@/constants/theme';
import { routes } from '@/navigation/routes';
import { selectActivityCompletion } from '@/store/activity-slice';
import { getApiRequest } from '@/store/api/base-query';
import { useAppSelector } from '@/store/hooks';
import { selectProfile } from '@/store/user-slice';
import { makeStyles } from '@/theme/make-styles';
import type { TreatmentActivity } from '@/types/activity';
import { activityEntryId } from '@/utils/treatment-plan';

const IMAGE_HEIGHT = 250;
const BODY_HEIGHT = 130;
const getHeaderColors = (colors: Colors) => ({
  material: { background: colors.primary, content: colors.white },
  questionnaire: { background: colors.primaryDark, content: colors.white },
  goal: { background: colors.primaryLight, content: colors.primaryDark },
  done: { background: colors.greyFill, content: colors.dark },
});

type ActivityFile = { id: number; fileType?: string; fileGroupType?: string; hasThumbnail?: boolean | number };

const kidImages = {
  material: require('@/assets/images/activities/quacker-education-material.png'),
  questionnaire: require('@/assets/images/activities/quacker-questionnaire.png'),
  goal: require('@/assets/images/activities/quacker-goal.png'),
};

type ActivityCardProps = {
  activity: TreatmentActivity;
  number: number;
  width: number;
};

export function ActivityCard({ activity, number, width }: ActivityCardProps) {
  const { t } = useTranslation();
  const styles = useStyles();
  const { theme } = useTheme();
  const headerColors = getHeaderColors(theme.colors);
  const completion = useAppSelector((state) => selectActivityCompletion(state, activity));
  const isDone = !!completion;
  const isKidTheme = !!useAppSelector(selectProfile)?.kid_theme;
  const fileBaseUrl = useAppSelector((state) => getApiRequest('admin', state).baseUrl);

  const fileUri = (file: ActivityFile, thumbnail: boolean) =>
    fileBaseUrl ? `${fileBaseUrl}/file/${file.id}${thumbnail ? '?thumbnail=1' : ''}` : undefined;

  const header = () => {
    if (activity.type === 'exercise') {
      const file = (activity.files as ActivityFile[] | undefined)?.[0];

      if (!file) {
        return (
          <IconHeader
            colors={isDone ? headerColors.done : headerColors.material}
            icon={{ type: 'material', name: 'fitness-center' }}
            label={t('tab.activities')}
          />
        );
      }

      const source =
        file.fileType === 'audio/mpeg'
          ? require('@/assets/images/activities/music.png')
          : { uri: fileUri(file, file.fileType === 'video/mp4') };

      return <Image contentFit="cover" source={source} style={styles.image} />;
    }

    if (activity.type === 'material') {
      const file = activity.file as ActivityFile | null | undefined;

      if (file && (file.hasThumbnail || file.fileGroupType === 'common.type.image')) {
        return <Image contentFit="cover" source={{ uri: fileUri(file, !!file.hasThumbnail) }} style={styles.image} />;
      }

      if (isKidTheme) {
        return <Image contentFit="contain" source={kidImages.material} style={styles.image} />;
      }

      return (
        <IconHeader
          colors={isDone ? headerColors.done : headerColors.material}
          detail={file?.fileGroupType ? t(file.fileGroupType) : undefined}
          icon={{ type: 'material', name: 'description' }}
          label={t('activity.material')}
        />
      );
    }

    if (isKidTheme) {
      return <Image contentFit="contain" source={kidImages[activity.type]} style={styles.image} />;
    }

    return activity.type === 'questionnaire' ? (
      <IconHeader
        colors={isDone ? headerColors.done : headerColors.questionnaire}
        image={require('@/assets/images/activities/questionnaire.png')}
        label={t('activity.questionnaire')}
      />
    ) : (
      <IconHeader
        colors={isDone ? headerColors.done : headerColors.goal}
        icon={{ type: 'material-community', name: 'bullseye-arrow' }}
        label={t('activity.goal.satisfaction')}
      />
    );
  };

  const questionCount = activity.questions?.length ?? 0;
  const details =
    activity.type === 'exercise' && (activity.sets ?? 0) > 0
      ? t('activity.number_of_sets_and_reps', { sets: activity.sets, reps: activity.reps })
      : activity.type === 'questionnaire'
        ? `${questionCount} ${t('activity.questions')}`
        : activity.type === 'goal' && activity.frequency
          ? t(`activity.goal.${activity.frequency}`)
          : undefined;
  // What the header picture shows; an exercise needs no word for its kind
  const kind =
    activity.type === 'material'
      ? t('activity.material')
      : activity.type === 'questionnaire'
        ? t('activity.questionnaire')
        : activity.type === 'goal'
          ? t('activity.goal.satisfaction')
          : undefined;
  const status = isDone ? t('activity.completed') : t('activity.to_do');
  const syncPending = completion === 'queued' ? t('common.sync_pending') : undefined;
  const entryId = activityEntryId(activity);

  return (
    <Pressable
      accessibilityLabel={[kind, activity.title, details, status, syncPending].filter(Boolean).join(', ')}
      accessibilityRole="button"
      style={({ pressed }) => [styles.card, { width }, pressed && styles.pressed]}
      onPress={() => router.push(routes.activity(activity.type, { id: entryId, date: activity.date, number }))}
    >
      <Grayscale enabled={isDone} style={styles.header}>
        {header()}
      </Grayscale>
      <View style={styles.body}>
        <Text numberOfLines={3} style={styles.title}>
          {activity.title}
        </Text>
        {activity.type === 'questionnaire' ? (
          <Text style={styles.details}>
            <Text style={styles.bold}>{questionCount}</Text> {t('activity.questions')}
          </Text>
        ) : (
          !!details && <Text style={[styles.details, activity.type === 'goal' && styles.bold]}>{details}</Text>
        )}
      </View>
      <View style={[styles.footer, isDone ? styles.footerDone : styles.footerToDo]}>
        {isDone ? (
          <Icon
            color={theme.colors.white}
            name={completion === 'queued' ? 'cloud-upload' : 'done'}
            size={22}
            type="material"
          />
        ) : null}
        <Text style={[styles.footerText, isDone && styles.footerTextDone]}>{status}</Text>
        {!!syncPending && <Text style={styles.footerSync}>· {syncPending}</Text>}
      </View>
    </Pressable>
  );
}

function IconHeader({
  icon,
  image,
  label,
  detail,
  colors,
}: {
  icon?: { type: string; name: string };
  image?: number;
  label: string;
  detail?: string;
  colors: { background: string; content: string };
}) {
  const styles = useStyles();

  return (
    <View style={[styles.iconHeader, { backgroundColor: colors.background }]}>
      <View style={styles.iconCentre}>
        {image !== undefined ? (
          <Image contentFit="contain" source={image} style={styles.iconImage} tintColor={colors.content} />
        ) : (
          icon && <Icon color={colors.content} name={icon.name} size={100} type={icon.type} />
        )}
        <Text numberOfLines={1} style={[styles.iconLabel, { color: colors.content }]}>
          {label}
        </Text>
      </View>
      {!!detail && <Text style={[styles.iconDetail, { color: colors.content }]}>{detail}</Text>}
    </View>
  );
}

const useStyles = makeStyles((theme) => ({
  card: {
    backgroundColor: theme.colors.white,
    borderColor: theme.colors.inputBackground,
    borderRadius: 5,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  pressed: {
    opacity: 0.85,
  },
  header: {
    height: IMAGE_HEIGHT,
  },
  image: {
    height: IMAGE_HEIGHT,
    width: '100%',
  },
  iconHeader: {
    height: IMAGE_HEIGHT,
  },
  iconCentre: {
    alignItems: 'center',
    flex: 1,
    gap: Spacing.one,
    justifyContent: 'center',
    padding: Spacing.two,
  },
  iconImage: {
    height: 100,
    width: 100,
  },
  iconLabel: {
    fontSize: 18,
    fontWeight: FontWeight.bold,
  },
  iconDetail: {
    marginBottom: 10,
    marginLeft: 10,
  },
  // A minimum, not a fixed height: grows with large system fonts instead of clipping
  body: {
    minHeight: BODY_HEIGHT,
    padding: 10,
    gap: 10,
  },
  title: {
    color: theme.colors.text,
    fontSize: 16,
    fontWeight: FontWeight.bold,
  },
  details: {
    color: theme.colors.text,
    fontSize: 16,
  },
  bold: {
    fontWeight: FontWeight.bold,
  },
  footer: {
    alignItems: 'center',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.one,
    minHeight: 48,
    padding: 10,
  },
  footerDone: {
    backgroundColor: theme.colors.primary,
  },
  footerToDo: {
    backgroundColor: theme.colors.grey4,
  },
  footerText: {
    color: theme.colors.dark,
    fontSize: 16,
    fontWeight: FontWeight.bold,
  },
  footerTextDone: {
    color: theme.colors.white,
  },
  footerSync: {
    color: theme.colors.white,
    flexShrink: 1,
    fontSize: 14,
  },
}));
