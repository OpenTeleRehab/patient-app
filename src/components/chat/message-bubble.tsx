import { Icon, Text, useTheme } from '@rneui/themed';
import { Image } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { describeMessage, isCallMessage } from '@/components/chat/message-content';
import { useVideoThumbnail } from '@/components/chat/use-video-thumbnail';
import { Spacing } from '@/constants/theme';
import { makeStyles } from '@/theme/make-styles';
import type { ChatMessage } from '@/types/chat';

type MessageBubbleProps = {
  message: ChatMessage;
  isOwn: boolean;
  // Said first by screen readers: the side and colour only show the sender visually
  senderName?: string;
  fileUri?: string;
  // The chat login for the server's file, sent as headers, never in the URL
  fileHeaders?: Record<string, string>;
  // Caches a server picture by its path rather than its signed URL, which changes with every login, so it also
  // shows offline once seen
  fileCacheKey?: string;
  locale?: string;
  onOpenFile: () => void;
};

// The theme's error red is 4:1 on the missed call's pink; this one is about 5.8:1
const MISSED_TEXT = '#B42318';

export function MessageBubble({
  message,
  isOwn,
  senderName,
  fileUri,
  fileHeaders,
  fileCacheKey,
  locale,
  onOpenFile,
}: MessageBubbleProps) {
  const styles = useStyles();
  const { theme } = useTheme();
  const { t } = useTranslation();
  const content = describeMessage(message, t);
  const kind = message.file?.kind ?? message.localFile?.kind;
  const time = new Date(message.createdAt).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  const isCall = isCallMessage(message);
  const textColor = content.isMissed ? MISSED_TEXT : isOwn ? theme.colors.white : theme.colors.text;
  const caption = isCall || message.text ? content.text : undefined;
  const sender = isOwn ? t('chat_message.you') : senderName;
  // A missed call has a light background on both sides, so its time needs the dark text
  const onBlue = isOwn && !(isCall && content.isMissed);
  // Our own message once the server has it (the old app's ✓); the server doesn't tell us when it's read
  const isSent = isOwn && !message.pending;
  const status = message.pending ? t('chat_message.sending') : isSent ? t('chat_message.sent') : undefined;
  const metaColor = onBlue ? theme.colors.white : theme.colors.textSecondary;
  const uploadId = message.file?.uploadId ?? message.localFile?.uploadId;
  const thumbnail = useVideoThumbnail(
    kind === 'video' ? fileUri : undefined,
    fileHeaders,
    [uploadId, fileCacheKey ?? fileUri].filter((key) => key !== undefined),
  );

  return (
    <View style={[styles.row, isOwn ? styles.rowOwn : styles.rowOther]}>
      <View
        accessibilityLabel={[sender, caption, time, status].filter(Boolean).join(', ')}
        accessible={!kind}
        style={[styles.bubble, isOwn ? styles.own : styles.other, isCall && content.isMissed && styles.missed]}
      >
        {kind ? (
          <Pressable
            // The caption and time are in this one element, so the attachment message is read once
            accessibilityLabel={[sender, t('chat_attachment.title'), caption, time, status].filter(Boolean).join(', ')}
            accessibilityRole="button"
            accessibilityState={{ disabled: !fileUri }}
            disabled={!fileUri}
            style={styles.media}
            onPress={onOpenFile}
          >
            {kind === 'image' && fileUri ? (
              <Image
                contentFit="cover"
                source={{ uri: fileUri, headers: fileHeaders, cacheKey: fileCacheKey }}
                style={styles.mediaFill}
              />
            ) : kind === 'video' && thumbnail ? (
              <>
                <Image contentFit="cover" source={thumbnail} style={styles.mediaFill} />
                <View style={styles.playOverlay}>
                  <Icon color={theme.colors.white} name="play-circle-filled" size={44} type="material" />
                </View>
              </>
            ) : (
              <View style={[styles.mediaFill, styles.videoPlaceholder]}>
                <Icon
                  color={theme.colors.white}
                  name={kind === 'video' ? 'play-circle-outline' : 'photo'}
                  size={44}
                  type="material"
                />
              </View>
            )}
          </Pressable>
        ) : null}
        {!!caption && (
          <View
            accessibilityElementsHidden={!!kind}
            importantForAccessibility={kind ? 'no-hide-descendants' : 'auto'}
            style={styles.textRow}
          >
            {isCall ? <Icon color={textColor} name={content.icon ?? 'call'} size={18} type="material" /> : null}
            <Text style={[styles.text, { color: textColor }]}>{caption}</Text>
          </View>
        )}
        <View
          accessibilityElementsHidden={!!kind}
          importantForAccessibility={kind ? 'no-hide-descendants' : 'auto'}
          style={styles.meta}
        >
          {message.pending ? (
            <>
              <Icon color={metaColor} name="schedule" size={12} type="material" />
              <Text style={[styles.metaText, onBlue && styles.metaOwn]}>{t('chat_message.sending')}</Text>
            </>
          ) : null}
          <Text style={[styles.metaText, onBlue && styles.metaOwn]}>{time}</Text>
          {isSent ? <Icon color={metaColor} name="done" size={14} type="material" /> : null}
        </View>
      </View>
    </View>
  );
}

const useStyles = makeStyles((theme) => ({
  row: {
    flexDirection: 'row',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
  },
  rowOwn: {
    justifyContent: 'flex-end',
  },
  rowOther: {
    justifyContent: 'flex-start',
  },
  bubble: {
    borderRadius: 14,
    gap: Spacing.one,
    maxWidth: '80%',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  own: {
    backgroundColor: theme.colors.primary,
    borderBottomRightRadius: 4,
  },
  other: {
    backgroundColor: theme.colors.inputBackground,
    borderBottomLeftRadius: 4,
  },
  // A missed call reads red on both sides, so it needs a light background
  missed: {
    backgroundColor: '#FDECEC',
  },
  media: {
    borderRadius: 10,
    height: 150,
    overflow: 'hidden',
    width: 200,
  },
  mediaFill: {
    height: '100%',
    width: '100%',
  },
  videoPlaceholder: {
    alignItems: 'center',
    backgroundColor: '#1F2933',
    justifyContent: 'center',
  },
  // Darkens the frame a little, so the white play icon also reads on a bright video
  playOverlay: {
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.25)',
    bottom: 0,
    justifyContent: 'center',
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  textRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: Spacing.one,
  },
  text: {
    flexShrink: 1,
    fontSize: 16,
  },
  meta: {
    alignItems: 'center',
    alignSelf: 'flex-end',
    flexDirection: 'row',
    gap: Spacing.one,
  },
  // 4.8:1 on the other side's grey bubble (the theme grey was 3.7:1)
  metaText: {
    color: theme.colors.textSecondary,
    fontSize: 12,
  },
  // 4.7:1 on the brand blue (the light blue before was 4:1)
  metaOwn: {
    color: theme.colors.white,
  },
}));
