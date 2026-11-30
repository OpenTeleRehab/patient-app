import { Button, Icon, Text, useTheme } from '@rneui/themed';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { completedTitle, completionIcon } from '@/components/activities/completion';
import { type MediaFile, MediaViewer } from '@/components/activities/media-viewer';
import { Stack } from '@/components/layout';
import { MainScreen } from '@/components/main-screen';
import { ReadAloudButton } from '@/components/read-aloud-button';
import { alert } from '@/confirm';
import { FontWeight, Spacing } from '@/constants/theme';
import { getErrorMessage } from '@/errors/api-error-message';
import { reportError } from '@/errors/report-error';
import { useLoading } from '@/hooks/use-loading';
import { useTreatmentActivity } from '@/hooks/use-treatment-activity';
import { useCanSync } from '@/session/use-session';
import { completeActivity } from '@/store/activity-slice';
import { getApiRequest } from '@/store/api/base-query';
import { formatLocalIsoDate } from '@/store/api/date-params';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { downloadMaterialFile } from '@/store/patient-data-thunks';
import { selectProfile } from '@/store/user-slice';
import { makeStyles } from '@/theme/make-styles';
import { toast } from '@/toast';

const timezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

type MaterialFile = MediaFile & { id: number; fileGroupType?: string; hasThumbnail?: boolean | number };

const isViewable = (file: MaterialFile) =>
  !!file.fileType &&
  (file.fileType.startsWith('image/') || file.fileType === 'video/mp4' || file.fileType === 'audio/mpeg');

export default function MaterialDetailScreen() {
  const { t } = useTranslation();
  const styles = useStyles();
  const { theme } = useTheme();
  const dispatch = useAppDispatch();
  const { track } = useLoading();
  const canSync = useCanSync();
  const params = useLocalSearchParams<{ id: string; number?: string }>();
  const { activity, isDone, completion } = useTreatmentActivity(Number(params.id));
  const isKidTheme = !!useAppSelector(selectProfile)?.kid_theme;
  const fileBaseUrl = useAppSelector((state) => getApiRequest('admin', state).baseUrl);
  const [isViewerOpen, setIsViewerOpen] = useState(false);

  if (!activity) {
    return (
      <MainScreen title={t('tab.activities')} onBack={() => router.back()}>
        <Text style={styles.missing}>{t('activity.no.task.for.this.day')}</Text>
      </MainScreen>
    );
  }

  const file = activity.file as MaterialFile | null | undefined;
  const number = params.number ?? '';
  const hasPicture = !!file && (!!file.hasThumbnail || file.fileGroupType === 'common.type.image');

  const complete = async () => {
    const outcome = await dispatch(completeActivity({ id: activity.id as number, timezone: timezone() })).unwrap();

    if (outcome === 'sent' || outcome === 'queued') {
      router.back();
    }
  };

  const download = async () => {
    if (!file) {
      return;
    }

    try {
      const isSaved = await track(dispatch(downloadMaterialFile(file)).unwrap());

      if (isSaved) {
        toast.success(t('activity.file_has_been_downloaded_successfully'));
      }
    } catch (error) {
      reportError(error, { action: 'downloadMaterialFile' });
      await alert({ variant: 'error', title: t('common.download'), message: getErrorMessage(error) });
    }
  };

  const header = hasPicture ? (
    <Image
      contentFit="cover"
      source={{ uri: fileBaseUrl ? `${fileBaseUrl}/file/${file.id}${file.hasThumbnail ? '?thumbnail=1' : ''}` : '' }}
      style={styles.picture}
    />
  ) : isKidTheme ? (
    <Image
      contentFit="contain"
      source={require('@/assets/images/activities/quacker-education-material.png')}
      style={styles.picture}
    />
  ) : (
    <View accessible style={styles.iconHeader}>
      <Icon color={theme.colors.white} name="description" size={88} type="material" />
      <Text style={styles.iconLabel}>{t('activity.material')}</Text>
      {!!file?.fileGroupType && <Text style={styles.iconDetail}>{t(file.fileGroupType)}</Text>}
    </View>
  );

  return (
    <MainScreen
      footer={
        <Button
          disabled={isDone || activity.date > formatLocalIsoDate()}
          icon={completionIcon(completion)}
          title={
            isDone
              ? completedTitle(t('activity.completed_task_number', { number }), completion, t)
              : t('activity.complete_task_number', { number })
          }
          onPress={complete}
        />
      }
      headerRight={<ReadAloudButton color={theme.colors.white} texts={[activity.title]} />}
      title={t('tab.activities')}
      onBack={() => router.back()}
    >
      <Stack space={Spacing.four}>
        {file && isViewable(file) ? (
          <Pressable
            accessibilityLabel={t('common.media')}
            accessibilityRole="imagebutton"
            onPress={() => setIsViewerOpen(true)}
          >
            {header}
          </Pressable>
        ) : (
          header
        )}
        <Text accessibilityRole="header" style={styles.title}>
          {activity.title}
        </Text>
        {!!file && (
          <Pressable
            accessibilityLabel={`${t('common.download')}, ${file.fileName ?? ''}`}
            accessibilityRole="button"
            accessibilityState={{ disabled: !canSync }}
            disabled={!canSync}
            style={({ pressed }) => [styles.download, pressed && styles.pressed]}
            onPress={download}
          >
            <Text numberOfLines={1} style={[styles.fileName, !canSync && styles.disabledText]}>
              {file.fileName}
            </Text>
            <Icon
              color={canSync ? theme.colors.primary : theme.colors.textSecondary}
              name="file-download"
              type="material"
            />
          </Pressable>
        )}
      </Stack>
      {isViewerOpen && file ? (
        <MediaViewer files={[file]} initialIndex={0} onClose={() => setIsViewerOpen(false)} />
      ) : null}
    </MainScreen>
  );
}

const useStyles = makeStyles((theme) => ({
  missing: {
    color: theme.colors.textSecondary,
    textAlign: 'center',
  },
  picture: {
    backgroundColor: theme.colors.inputBackground,
    borderRadius: 12,
    height: 220,
    width: '100%',
  },
  iconHeader: {
    alignItems: 'center',
    backgroundColor: theme.colors.primary,
    borderRadius: 12,
    gap: Spacing.one,
    justifyContent: 'center',
    minHeight: 220,
    padding: Spacing.three,
  },
  iconLabel: {
    color: theme.colors.white,
    fontSize: 18,
    fontWeight: FontWeight.bold,
  },
  iconDetail: {
    color: theme.colors.white,
  },
  title: {
    color: theme.colors.text,
    fontSize: 22,
    fontWeight: FontWeight.bold,
    textAlign: 'center',
  },
  download: {
    alignItems: 'center',
    borderColor: theme.colors.fieldBorder,
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: 'row',
    gap: Spacing.two,
    minHeight: 48,
    paddingHorizontal: Spacing.three,
  },
  pressed: {
    backgroundColor: theme.colors.fieldBackground,
  },
  fileName: {
    color: theme.colors.primary,
    flex: 1,
    fontSize: 16,
    textDecorationLine: 'underline',
  },
  disabledText: {
    color: theme.colors.textSecondary,
  },
}));
