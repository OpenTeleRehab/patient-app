import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useNetInfo } from '@react-native-community/netinfo';
import { Text, useTheme } from '@rneui/themed';
import { File } from 'expo-file-system';
import { Image } from 'expo-image';
import { router, Stack, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AccessibilityInfo,
  ActivityIndicator,
  AppState,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { chatAuthHeaders, chatFileUrl, selectChatUrls } from '@/chat/rocketchat-api';
import { type MediaFile, MediaViewer } from '@/components/activities/media-viewer';
import { CallHeaderButtons } from '@/components/call/call-header-buttons';
import { AttachmentSheet, type PickedFile } from '@/components/chat/attachment-sheet';
import { ChatComposer } from '@/components/chat/chat-composer';
import { ContactAvatar } from '@/components/chat/contact-avatar';
import { MessageBubble } from '@/components/chat/message-bubble';
import { describeMessage } from '@/components/chat/message-content';
import { contactPresence, presenceLabelKey } from '@/components/chat/presence';
import { ServerDownBanner } from '@/components/chat/server-down-banner';
import { useConnectionBannerHeight } from '@/components/connection-banner';
import { EmptyState } from '@/components/empty-state';
import { HeaderBar } from '@/components/header-bar';
import { Spacing } from '@/constants/theme';
import { reportError } from '@/errors/report-error';
import { useFindChatRoom } from '@/hooks/use-find-chat-room';
import { useLoading } from '@/hooks/use-loading';
import { dismissMissedCallNotifications } from '@/notifications/missed-call';
import {
  activeRoomChanged,
  selectChatAuth,
  selectIsChatServerDown,
  selectLoadingEarlierRoomId,
} from '@/store/chat-connection-slice';
import { selectChatRoom } from '@/store/chat-slice';
import {
  loadChatHistory,
  loadEarlierChatHistory,
  markChatRoomRead,
  outboxFileUri,
  sendChatAttachment,
  sendChatText,
} from '@/store/chat-thunks';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { selectLanguages } from '@/store/language-slice';
import { selectIsHealthWorker } from '@/store/session-slice';
import { selectLanguageId } from '@/store/translation-slice';
import { selectProfile } from '@/store/user-slice';
import { makeStyles } from '@/theme/make-styles';
import { toast } from '@/toast';
import type { ChatMessage } from '@/types/chat';
import { chooseGalleryDestination, DownloadFailedError, downloadTo, saveLocalFile } from '@/utils/downloads';
import { decodeFileName, downloadTimestamp, safeFileName } from '@/utils/file-name';

const dayKey = (time: number) => new Date(time).toDateString();

export default function ChatScreen() {
  const styles = useStyles();
  const { theme } = useTheme();
  const { t } = useTranslation();
  const dispatch = useAppDispatch();
  const insets = useSafeAreaInsets();
  const bannerHeight = useConnectionBannerHeight();
  const { track } = useLoading();
  const { roomId } = useLocalSearchParams<{ roomId: string }>();
  const room = useAppSelector((state) => selectChatRoom(state, roomId));
  const auth = useAppSelector(selectChatAuth);
  const apiUrl = useAppSelector((state) => selectChatUrls(state).apiUrl);
  const profile = useAppSelector(selectProfile);
  const isHealthWorker = useAppSelector(selectIsHealthWorker);
  const isLoadingEarlier = useAppSelector(selectLoadingEarlierRoomId) === roomId;
  const languageId = useAppSelector(selectLanguageId);
  const locale = useAppSelector(selectLanguages).find((language) => language.id === languageId)?.code;
  const { isConnected, isInternetReachable } = useNetInfo();
  const isOnline = !!isConnected && isInternetReachable !== false;
  // Saved messages still read and new ones queue (sent once it's back), as offline
  const isServerDown = useAppSelector(selectIsChatServerDown) && isOnline;
  const sheet = useRef<BottomSheetModal>(null);
  const list = useRef<FlatList<ChatMessage>>(null);
  const isDownloading = useRef(false);
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);
  const [viewerIndex, setViewerIndex] = useState<number>();
  const [isFocused, setIsFocused] = useState(false);
  const ownUserId = auth?.userId ?? profile?.chat_user_id;
  const isLoggedIn = !!auth;
  const isFindingRoom = useFindChatRoom(roomId) && !isServerDown;

  useFocusEffect(
    useCallback(() => {
      setIsFocused(true);
      dispatch(activeRoomChanged(roomId));
      dismissMissedCallNotifications(roomId);
      return () => {
        setIsFocused(false);
        dispatch(activeRoomChanged(null));
      };
    }, [dispatch, roomId]),
  );

  // On opening, and on each chat login (reconnect): the newest page, and the room marked read on the server
  useEffect(() => {
    if (isFocused && isLoggedIn) {
      dispatch(loadChatHistory(roomId));
      dispatch(markChatRoomRead(roomId));
    }
  }, [dispatch, isFocused, isLoggedIn, roomId]);

  // Messages that arrived while the app was in the background stay unread until it comes back to this chat
  useEffect(() => {
    if (!isFocused) {
      return;
    }

    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        dispatch(markChatRoomRead(roomId));
      }
    });

    return () => subscription.remove();
  }, [dispatch, isFocused, roomId]);

  // The composer sits on the keyboard while it's open, without the home indicator gap under it
  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', () => setIsKeyboardOpen(true));
    const hidden = Keyboard.addListener('keyboardDidHide', () => setIsKeyboardOpen(false));

    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);

  // Screen readers hear a message arriving in the open room; the first one seen on opening isn't new
  const newest = room?.messages[0];
  const lastSeenId = useRef<string>(undefined);

  useEffect(() => {
    if (!newest) {
      return;
    }

    if (lastSeenId.current && lastSeenId.current !== newest._id && newest.userId !== ownUserId && isFocused) {
      AccessibilityInfo.announceForAccessibility(`${room?.name}, ${describeMessage(newest, t).text}`);
    }

    lastSeenId.current = newest._id;
  }, [isFocused, newest, ownUserId, room?.name, t]);

  if (!room) {
    return (
      <View style={styles.container}>
        <Stack.Screen options={{ headerShown: false }} />
        <HeaderBar onBack={() => router.back()} />
        {isFindingRoom ? (
          <View style={styles.finding}>
            <ActivityIndicator accessibilityLabel={t('common.loading')} color={theme.colors.primary} size="large" />
          </View>
        ) : (
          <EmptyState icon="chat-bubble-outline" title={t('chat_message.no_conversation')} />
        )}
      </View>
    );
  }

  const fileHeaders = chatAuthHeaders(auth);
  const fileOf = (
    message: ChatMessage,
  ): { uri?: string; headers?: Record<string, string>; cacheKey?: string } | undefined => {
    if (message.localFile) {
      return { uri: outboxFileUri(message.localFile.uri) };
    }

    if (message.file) {
      // The login goes as headers, not in the URL. Without one (offline), the picture already in the image cache
      // still shows: the cache is keyed by the file's path.
      return { uri: chatFileUrl(apiUrl, message.file.path), headers: fileHeaders, cacheKey: message.file.path };
    }

    return undefined;
  };

  // Attachments oldest first, for swiping through them full screen
  const mediaMessages = room.messages.filter((message) => message.file || message.localFile).reverse();
  const mediaFiles: MediaFile[] = mediaMessages.map((message) => ({
    id: message._id,
    uri: fileOf(message)?.uri ?? '',
    headers: message.file ? fileHeaders : undefined,
    fileType: (message.file?.kind ?? message.localFile?.kind) === 'video' ? 'video/*' : 'image/*',
    fileName: message.localFile?.name ?? message.file?.path.replace(/^.*\//, ''),
  }));

  const download = async (file: MediaFile) => {
    // The loading overlay only blocks a second tap once the save has started, after the permission step
    if (isDownloading.current) {
      return;
    }

    isDownloading.current = true;

    try {
      const message = mediaMessages.find((item) => item._id === file.id);
      // Offline, a picture seen before is still in the image cache (keyed by its path)
      const cachedPath =
        !isOnline && message?.file?.kind === 'image' ? await Image.getCachePathAsync(message.file.path) : null;
      const localUri =
        (message?.localFile ? outboxFileUri(message.localFile.uri) : null) ??
        (cachedPath ? `file://${cachedPath.replace(/^file:\/\//, '')}` : null);

      if (!file.uri || (!localUri && !isOnline)) {
        toast.error(t('error.message.network.error'));
        return;
      }

      const destination = await chooseGalleryDestination(file.fileType?.startsWith('video') ? 'video' : 'image');

      if (!destination) {
        return;
      }

      // A server file's name comes from its URL path; one picked on this device is already plain
      const name = message?.localFile ? message.localFile.name : decodeFileName(file.fileName ?? 'attachment');
      const fileName = safeFileName(`${downloadTimestamp()}-${name}`);

      await track(
        localUri
          ? saveLocalFile(new File(localUri), fileName, destination)
          : downloadTo(file.uri, fileName, destination, file.headers),
      );

      toast.success(t('activity.file_has_been_downloaded_successfully'));
    } catch (error) {
      if (error instanceof DownloadFailedError) {
        toast.error(t('error.message.network.error'));
      } else {
        // Saving failed (storage full, a format the gallery refuses): not the connection
        reportError(error, { source: 'chat-download' });
        toast.error(t('chat_attachment.save_failed'));
      }
    } finally {
      isDownloading.current = false;
    }
  };

  // One after another: each is queued once its copy is made, so together they'd appear in the order the copies
  // finish (small files first) instead of the order picked
  const sendFiles = async (files: PickedFile[]) => {
    list.current?.scrollToOffset({ offset: 0, animated: true });

    for (const file of files) {
      await dispatch(sendChatAttachment({ rid: room.rid, file }));
    }
  };

  // Presence is stale offline or with the chat server down, so it isn't shown then
  const presence = contactPresence(room.contact.status, isOnline && !isServerDown);

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <HeaderBar
        right={isHealthWorker ? <CallHeaderButtons rid={room.rid} /> : undefined}
        subtitle={presence ? t(presenceLabelKey(presence)) : undefined}
        title={room.name}
        titleImage={<ContactAvatar name={room.name} presence={presence} size={36} onPrimary />}
        onBack={() => router.back()}
      />
      {isServerDown ? <ServerDownBanner /> : null}
      <KeyboardAvoidingView
        behavior="padding"
        // Offline, the connection bar above the app moves this screen down
        keyboardVerticalOffset={bannerHeight}
        style={styles.container}
      >
        <FlatList
          ref={list}
          inverted
          contentContainerStyle={styles.listContent}
          data={room.messages}
          keyboardShouldPersistTaps="handled"
          keyExtractor={(message) => message._id}
          ListFooterComponent={
            isLoadingEarlier ? (
              <ActivityIndicator
                accessibilityLabel={t('chat_message.load_earlier')}
                color={theme.colors.primary}
                style={styles.loadingEarlier}
              />
            ) : undefined
          }
          renderItem={({ item, index }) => {
            // Newest first: a new day starts where the next (older) message is from another day
            const older = room.messages[index + 1];
            const isNewDay = !older || dayKey(older.createdAt) !== dayKey(item.createdAt);
            const file = fileOf(item);

            return (
              <View>
                {isNewDay ? (
                  <Text accessibilityRole="header" style={styles.day}>
                    {new Date(item.createdAt).toLocaleDateString(locale, {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    })}
                  </Text>
                ) : null}
                <MessageBubble
                  fileCacheKey={file?.cacheKey}
                  fileHeaders={file?.headers}
                  fileUri={file?.uri}
                  isOwn={item.userId === ownUserId}
                  locale={locale}
                  message={item}
                  senderName={room.name}
                  onOpenFile={() => setViewerIndex(mediaMessages.findIndex((message) => message._id === item._id))}
                />
              </View>
            );
          }}
          style={styles.list}
          onEndReached={() => dispatch(loadEarlierChatHistory(room.rid))}
          onEndReachedThreshold={0.3}
        />
        {presence === 'offline' && (
          <Text accessibilityLiveRegion="polite" style={styles.notOnline}>
            {t('chat_message.therapist_is_not_online')}
          </Text>
        )}
        <ChatComposer
          bottomInset={isKeyboardOpen ? 0 : insets.bottom}
          onAttach={() => {
            // The open keyboard would push the sheet up over the messages and stay up behind it
            Keyboard.dismiss();
            sheet.current?.present();
          }}
          onSend={(text) => {
            dispatch(sendChatText({ rid: room.rid, text }));
            list.current?.scrollToOffset({ offset: 0, animated: true });
          }}
        />
      </KeyboardAvoidingView>
      <AttachmentSheet roomId={room.rid} sheetRef={sheet} onPicked={sendFiles} />
      {viewerIndex !== undefined && viewerIndex >= 0 && (
        <MediaViewer
          files={mediaFiles}
          initialIndex={viewerIndex}
          rotatable={false}
          onClose={() => setViewerIndex(undefined)}
          onDownload={download}
        />
      )}
    </View>
  );
}

const useStyles = makeStyles((theme) => ({
  container: {
    backgroundColor: theme.colors.white,
    flex: 1,
  },
  finding: {
    flex: 1,
    justifyContent: 'center',
  },
  list: {
    backgroundColor: theme.colors.fieldBackground,
  },
  listContent: {
    paddingVertical: Spacing.two,
  },
  loadingEarlier: {
    marginVertical: Spacing.three,
  },
  day: {
    alignSelf: 'center',
    color: theme.colors.textSecondary,
    fontSize: 13,
    marginVertical: Spacing.two,
  },
  // 5.4:1 on this background (the theme grey was 4.1:1)
  notOnline: {
    backgroundColor: theme.colors.fieldBackground,
    color: theme.colors.textSecondary,
    fontSize: 14,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    textAlign: 'center',
  },
}));
