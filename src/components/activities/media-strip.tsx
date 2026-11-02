import { Image } from 'expo-image';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, useWindowDimensions, View } from 'react-native';

import { type MediaFile, MediaViewer } from '@/components/activities/media-viewer';
import { Spacing } from '@/constants/theme';
import { getApiRequest } from '@/store/api/base-query';
import { useAppSelector } from '@/store/hooks';
import { makeStyles } from '@/theme/make-styles';

const HEIGHT = 260;

export function MediaStrip({ files, horizontalInset }: { files: MediaFile[]; horizontalInset: number }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const { width: windowWidth } = useWindowDimensions();
  const width = windowWidth - horizontalInset * 2;
  const fileBaseUrl = useAppSelector((state) => getApiRequest('admin', state).baseUrl);
  const [index, setIndex] = useState(0);
  const [opened, setOpened] = useState<number>();

  if (!files.length) {
    return null;
  }

  const preview = (file: MediaFile) =>
    file.fileType === 'audio/mpeg'
      ? require('@/assets/images/activities/music.png')
      : {
          uri: fileBaseUrl
            ? `${fileBaseUrl}/file/${file.id}${file.fileType === 'video/mp4' ? '?thumbnail=1' : ''}`
            : '',
        };

  return (
    <View>
      <FlatList
        horizontal
        pagingEnabled
        data={files}
        keyExtractor={(file) => String(file.id)}
        renderItem={({ item, index: position }) => (
          <Pressable
            accessibilityLabel={`${t('common.media')} ${position + 1}/${files.length}`}
            accessibilityRole="imagebutton"
            style={{ width }}
            onPress={() => setOpened(position)}
          >
            <Image contentFit="cover" source={preview(item)} style={styles.image} />
            {item.fileType === 'video/mp4' && (
              <View style={styles.playBadge}>
                <View style={styles.playTriangle} />
              </View>
            )}
          </Pressable>
        )}
        showsHorizontalScrollIndicator={false}
        style={{ width }}
        onMomentumScrollEnd={(event) => setIndex(Math.round(event.nativeEvent.contentOffset.x / width))}
      />
      {files.length > 1 && (
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.dots}>
          {files.map((file, position) => (
            <View key={file.id} style={[styles.dot, position === index && styles.dotCurrent]} />
          ))}
        </View>
      )}
      {opened !== undefined && <MediaViewer files={files} initialIndex={opened} onClose={() => setOpened(undefined)} />}
    </View>
  );
}

const useStyles = makeStyles((theme) => ({
  image: {
    backgroundColor: theme.colors.inputBackground,
    borderRadius: 12,
    height: HEIGHT,
    width: '100%',
  },
  playBadge: {
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    borderRadius: 32,
    height: 64,
    justifyContent: 'center',
    left: '50%',
    marginLeft: -32,
    marginTop: -32,
    position: 'absolute',
    top: '50%',
    width: 64,
  },
  playTriangle: {
    borderBottomColor: 'transparent',
    borderBottomWidth: 14,
    borderLeftColor: theme.colors.white,
    borderLeftWidth: 22,
    borderTopColor: 'transparent',
    borderTopWidth: 14,
    marginLeft: 6,
  },
  dots: {
    flexDirection: 'row',
    gap: Spacing.two,
    justifyContent: 'center',
    paddingTop: Spacing.three,
  },
  dot: {
    backgroundColor: theme.colors.inputBackground,
    borderRadius: 5,
    height: 10,
    width: 10,
  },
  dotCurrent: {
    backgroundColor: theme.colors.primary,
  },
}));
