import { Icon, Text, useTheme } from '@rneui/themed';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AccessibilityInfo,
  FlatList,
  type LayoutChangeEvent,
  Modal,
  Pressable,
  useWindowDimensions,
  View,
} from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { useScreenCover } from '@/components/screen-cover';
import { ZoomableImage } from '@/components/zoomable-image';
import { FontWeight, Spacing } from '@/constants/theme';
import { getApiRequest } from '@/store/api/base-query';
import { useAppSelector } from '@/store/hooks';
import { makeStyles } from '@/theme/make-styles';
import { ToastHost } from '@/toast/toast-host';
import { canRotate, lockLandscape, lockPortrait } from '@/utils/screen-orientation';

export type MediaFile = {
  id: number | string;
  fileType?: string;
  fileName?: string;
  uri?: string;
  // e.g. the chat login, so no credentials go in the URL
  headers?: Record<string, string>;
};

// A drag past this distance, or a flick faster than this, closes the viewer; shorter ones spring back
const DISMISS_DISTANCE = 120;
const DISMISS_VELOCITY = 800;
// Sideways first means the user is swiping to the next file
const DISMISS_SLOP = 20;

const isVideo = (file: MediaFile) => !!file.fileType?.startsWith('video/');
const isAudio = (file: MediaFile) => file.fileType === 'audio/mpeg';

function Player({ uri, headers, audio }: { uri: string; headers?: Record<string, string>; audio: boolean }) {
  const styles = useStyles();
  const player = useVideoPlayer({ uri, headers }, (created) => created.play());

  return audio ? (
    <View style={styles.audio}>
      <Image contentFit="contain" source={require('@/assets/images/activities/music.png')} style={styles.music} />
      <VideoView nativeControls player={player} style={styles.audioControls} />
    </View>
  ) : (
    <VideoView
      nativeControls
      contentFit="contain"
      fullscreenOptions={{ enable: true }}
      player={player}
      style={styles.fill}
    />
  );
}

type MediaViewerProps = {
  files: MediaFile[];
  initialIndex: number;
  onClose: () => void;
  onDownload?: (file: MediaFile) => void;
  // The landscape toggle in the toolbar
  rotatable?: boolean;
};

// Only the file shown gets a player, so media stops once swiped away
export function MediaViewer(props: MediaViewerProps) {
  const styles = useStyles();

  return (
    // Drawn under the status and navigation bars on purpose, with its own safe area: the app's insets don't fit a
    // modal over everything (offline, the connection bar sets the top inset to 0). Transparent so the screen behind
    // shows through as a swipe down fades the black away
    <Modal
      navigationBarTranslucent
      statusBarTranslucent
      transparent
      visible
      animationType="fade"
      // iOS: the modal turns only to orientations listed here; the viewer's button locks one of them
      supportedOrientations={['portrait', 'landscape-left', 'landscape-right']}
      onRequestClose={props.onClose}
    >
      {/* A modal is a window of its own: Gesture Handler (the image zoom) needs its root view inside it on Android */}
      <GestureHandlerRootView style={styles.root}>
        <SafeAreaProvider>
          <MediaViewerContent {...props} />
          {/* The app's toasts are under this modal: results of actions taken here (a download) show in it */}
          <ToastHost bottomOffset={Spacing.four} />
        </SafeAreaProvider>
      </GestureHandlerRootView>
    </Modal>
  );
}

function MediaViewerContent({ files, initialIndex, onClose, onDownload, rotatable = true }: MediaViewerProps) {
  const { t } = useTranslation();
  const styles = useStyles();
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  // Measured, not the window's: in a modal the window size arrives after a turn, which left pages the old width
  const [width, setWidth] = useState(windowWidth);
  // The list's latest measured width, ahead of `width` until the next render: after a turn the list first reports its
  // content at the old page width, which still matched `width` and was taken for the new layout
  const listWidth = useRef(windowWidth);
  const fileBaseUrl = useAppSelector((state) => getApiRequest('admin', state).baseUrl);
  const [index, setIndex] = useState(initialIndex);
  const [isZoomed, setIsZoomed] = useState(false);
  const [isLandscape, setIsLandscape] = useState(false);
  const [isTurning, setIsTurning] = useState(false);
  const list = useRef<FlatList<MediaFile>>(null);
  // Only a swipe picks the file shown: turning the screen moves the list too, which read as one
  const isDragging = useRef(false);
  const dragY = useSharedValue(0);
  // A turn is hidden: the content fades out, the screen turns, and it fades in once laid out the new way. Shown
  // throughout, it jumped several times: laid out for the old orientation until the new window size reached JS, then
  // the pages at their new width but the old offset (parts of two files), then back on the file shown.
  const contentOpacity = useSharedValue(1);
  // The orientation being turned to, until the list is laid out that way
  const turningTo = useRef<'landscape' | 'portrait' | null>(null);
  const isLaidOutForTurn = useRef(false);
  const revealTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const isClosed = useRef(false);

  useScreenCover(isLandscape || isTurning);

  // The rest of the app is portrait only: back to it however the viewer closes
  useEffect(() => {
    // Set again here: Fast Refresh runs the cleanup and then this, and the turn would otherwise never finish
    isClosed.current = false;

    return () => {
      isClosed.current = true;
      clearTimeout(revealTimer.current);
      void lockPortrait();
    };
  }, []);

  const reveal = () => {
    setIsTurning(false);
    clearTimeout(revealTimer.current);
    turningTo.current = null;
    isLaidOutForTurn.current = false;
    // One frame for the list's new offset to be drawn before it shows
    requestAnimationFrame(() => {
      contentOpacity.set(withTiming(1, { duration: 200 }));
    });
  };

  // Turning changes the page width: keep the file shown in place. Only once the list's content has the new width: set
  // before, an offset past the old, shorter content was cut short, and the last file turned into an earlier one
  const onContentSizeChange = (contentWidth: number) => {
    if (Math.abs(contentWidth - files.length * listWidth.current) >= 1) {
      return;
    }

    list.current?.scrollToOffset({ offset: index * listWidth.current, animated: false });

    if (isLaidOutForTurn.current) {
      reveal();
    }
  };

  const turn = async (landscape: boolean) => {
    if (isClosed.current) {
      return;
    }

    setIsLandscape(landscape);
    // In case the new layout never arrives (the device didn't turn)
    revealTimer.current = setTimeout(reveal, 1500);

    if (!(await (landscape ? lockLandscape() : lockPortrait()))) {
      reveal();
    }
  };

  const toggleLandscape = () => {
    // A second tap during a turn would leave the toggle and the screen out of step
    if (turningTo.current) {
      return;
    }

    const next = !isLandscape;

    turningTo.current = next ? 'landscape' : 'portrait';
    // A swipe whose scroll never ended would make the turn's scrolling pick the file
    isDragging.current = false;
    setIsTurning(true);
    contentOpacity.set(
      withTiming(0, { duration: 120 }, (finished) => {
        if (finished) {
          scheduleOnRN(turn, next);
        }
      }),
    );
  };

  const onListLayout = ({ nativeEvent: { layout } }: LayoutChangeEvent) => {
    listWidth.current = layout.width;
    if (turningTo.current && (layout.width > layout.height ? 'landscape' : 'portrait') === turningTo.current) {
      isLaidOutForTurn.current = true;

      // The width the list already had: its content won't change to reveal it
      if (layout.width === width) {
        reveal();
      }
    }

    setWidth(layout.width);
  };

  // The arrows and the counter's adjustable action do what a swipe does, for anyone who can't swipe
  const goTo = (target: number) => {
    if (target < 0 || target >= files.length) {
      return;
    }

    list.current?.scrollToIndex({ index: target, animated: true });
    setIndex(target);
    setIsZoomed(false);
    AccessibilityInfo.announceForAccessibility(`${t('common.media')} ${target + 1}/${files.length}`);
  };

  // Off while zoomed, where a drag moves the picture
  const swipeToClose = Gesture.Pan()
    .enabled(!isZoomed)
    .maxPointers(1)
    .activeOffsetY(DISMISS_SLOP)
    .failOffsetX([-DISMISS_SLOP, DISMISS_SLOP])
    .onUpdate((event) => {
      dragY.value = Math.max(event.translationY, 0);
    })
    .onEnd((event, success) => {
      if (success && (event.translationY > DISMISS_DISTANCE || event.velocityY > DISMISS_VELOCITY)) {
        dragY.value = withTiming(windowHeight, { duration: 200 }, (finished) => {
          if (finished) {
            scheduleOnRN(onClose);
          }
        });
      } else {
        dragY.value = withTiming(0, { duration: 200 });
      }
    });

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: interpolate(dragY.value, [0, windowHeight], [1, 0], Extrapolation.CLAMP),
  }));

  const controlsStyle = useAnimatedStyle(() => ({
    opacity: interpolate(dragY.value, [0, DISMISS_DISTANCE], [1, 0], Extrapolation.CLAMP),
  }));

  const pageStyle = useAnimatedStyle(() => ({ transform: [{ translateY: dragY.value }] }));

  const contentStyle = useAnimatedStyle(() => ({ opacity: contentOpacity.value }));

  const uriOf = (file: MediaFile) => file.uri ?? (fileBaseUrl ? `${fileBaseUrl}/file/${file.id}` : '');

  return (
    // iOS: the screen behind isn't read while the viewer is open, and VoiceOver's escape gesture (two-finger scrub)
    // closes it, as the swipe can't be made there
    <View accessibilityViewIsModal style={styles.root} onAccessibilityEscape={onClose}>
      {/* A square of the screen's longer side rather than the window's size: on a turn the window turns first and the
          views get the new size a little later, and in between a backdrop of the old size left the screen behind
          showing (the modal's window is transparent on Android, whatever `transparent` says) */}
      <Animated.View
        style={[
          styles.backdrop,
          { height: Math.max(windowWidth, windowHeight), width: Math.max(windowWidth, windowHeight) },
          backdropStyle,
        ]}
      />
      <Animated.View style={[styles.root, contentStyle]}>
        <Animated.View
          style={[
            styles.toolbar,
            {
              paddingTop: insets.top,
              paddingLeft: Math.max(insets.left, Spacing.two),
              paddingRight: Math.max(insets.right, Spacing.two),
            },
            controlsStyle,
          ]}
        >
          <View style={styles.pagination}>
            {/* One adjustable element for screen readers (swipe up / down for the next / previous file) */}
            <View
              accessible
              accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
              accessibilityLabel={t('common.media')}
              accessibilityRole="adjustable"
              accessibilityValue={{ text: `${index + 1}/${files.length}` }}
              style={styles.counterBox}
              onAccessibilityAction={(event) =>
                goTo(event.nativeEvent.actionName === 'increment' ? index + 1 : index - 1)
              }
            >
              <View style={styles.counterPill}>
                <Text style={styles.counter}>{`${index + 1} / ${files.length}`}</Text>
              </View>
            </View>
          </View>
          {rotatable && canRotate() ? (
            <Icon
              accessibilityLabel={t('common.zoom.in.out')}
              accessibilityRole="togglebutton"
              accessibilityState={{ checked: isLandscape }}
              color={theme.colors.white}
              containerStyle={styles.button}
              name={isLandscape ? 'fullscreen-exit' : 'fullscreen'}
              size={34}
              type="material"
              onPress={toggleLandscape}
            />
          ) : null}
          {onDownload && files[index] ? (
            <Icon
              accessibilityLabel={t('common.download')}
              accessibilityRole="button"
              color={theme.colors.white}
              containerStyle={styles.button}
              name="save-alt"
              size={30}
              type="material"
              onPress={() => onDownload(files[index])}
            />
          ) : null}
          <Icon
            accessibilityLabel={t('common.close')}
            accessibilityRole="button"
            color={theme.colors.white}
            containerStyle={styles.button}
            name="close"
            size={32}
            type="material"
            onPress={onClose}
          />
        </Animated.View>
        <View style={styles.root}>
          <GestureDetector gesture={swipeToClose}>
            <Animated.View style={[styles.root, pageStyle]}>
              <FlatList
                ref={list}
                horizontal
                pagingEnabled
                data={files}
                extraData={{ index, width }}
                getItemLayout={(_data, position) => ({ length: width, offset: width * position, index: position })}
                initialScrollIndex={initialIndex}
                keyExtractor={(file) => String(file.id)}
                renderItem={({ item, index: position }) => (
                  // The page spans the list (so swiping slides edge to edge); the file stays clear of the cutout and
                  // the navigation bar at the sides in landscape
                  <View style={[styles.page, { paddingLeft: insets.left, paddingRight: insets.right, width }]}>
                    {isVideo(item) || isAudio(item) ? (
                      position === index ? (
                        <Player audio={isAudio(item)} headers={item.headers} uri={uriOf(item)} />
                      ) : null
                    ) : (
                      <ZoomableImage
                        accessibilityLabel={t('common.media')}
                        source={{ uri: uriOf(item), headers: item.headers }}
                        onZoomChange={setIsZoomed}
                      />
                    )}
                  </View>
                )}
                scrollEnabled={!isZoomed}
                showsHorizontalScrollIndicator={false}
                onContentSizeChange={onContentSizeChange}
                onLayout={onListLayout}
                onMomentumScrollEnd={(event) => {
                  if (!isDragging.current || turningTo.current) {
                    return;
                  }

                  isDragging.current = false;
                  setIndex(Math.round(event.nativeEvent.contentOffset.x / listWidth.current));
                  setIsZoomed(false);
                }}
                onScrollBeginDrag={() => {
                  isDragging.current = true;
                }}
              />
            </Animated.View>
          </GestureDetector>
          {files.length > 1 ? (
            <>
              <Animated.View style={[styles.arrow, { left: Math.max(insets.left, Spacing.two) }, controlsStyle]}>
                <PageArrow direction="previous" disabled={index === 0} onPress={() => goTo(index - 1)} />
              </Animated.View>
              <Animated.View style={[styles.arrow, { right: Math.max(insets.right, Spacing.two) }, controlsStyle]}>
                <PageArrow direction="next" disabled={index === files.length - 1} onPress={() => goTo(index + 1)} />
              </Animated.View>
            </>
          ) : null}
        </View>
        <View style={{ height: insets.bottom }} />
      </Animated.View>
    </View>
  );
}

function PageArrow({
  direction,
  disabled,
  onPress,
}: {
  direction: 'previous' | 'next';
  disabled: boolean;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const styles = useStyles();
  const { theme } = useTheme();

  // RNE's Icon presses only the glyph, so its feedback was a square inside the circle; the whole circle presses here
  return (
    <Pressable
      accessibilityLabel={t(direction === 'previous' ? 'common.previous' : 'common.next')}
      accessibilityRole="button"
      disabled={disabled}
      style={({ pressed }) => [
        styles.arrowButton,
        disabled ? styles.arrowDisabled : null,
        pressed ? styles.arrowPressed : null,
      ]}
      onPress={onPress}
    >
      <Icon color={theme.colors.white} name={direction === 'previous' ? 'chevron-left' : 'chevron-right'} size={40} />
    </Pressable>
  );
}

const useStyles = makeStyles((theme) => ({
  root: {
    flex: 1,
  },
  backdrop: {
    backgroundColor: '#000000',
    left: 0,
    position: 'absolute',
    top: 0,
  },
  toolbar: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: Spacing.two,
    justifyContent: 'flex-end',
    paddingBottom: Spacing.one,
  },
  // 44×44 touch target
  button: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    minWidth: 48,
  },
  page: {
    flex: 1,
    justifyContent: 'center',
  },
  fill: {
    flex: 1,
    width: '100%',
  },
  audio: {
    alignItems: 'center',
    flex: 1,
    justifyContent: 'center',
  },
  music: {
    height: 160,
    width: 160,
  },
  audioControls: {
    height: 80,
    width: '100%',
  },
  pagination: {
    alignItems: 'flex-start',
    flex: 1,
  },
  // 44 px high touch target for the screen reader's focus; the pill drawn inside it can be smaller
  counterBox: {
    justifyContent: 'center',
    minHeight: 48,
  },
  counterPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 18,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  arrow: {
    marginTop: -24,
    position: 'absolute',
    top: '50%',
  },
  // Dark enough that the white chevron stays visible (3:1) over a white picture
  arrowButton: {
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    borderRadius: 24,
    height: 48,
    justifyContent: 'center',
    width: 48,
  },
  arrowDisabled: {
    opacity: 0.4,
  },
  arrowPressed: {
    opacity: 0.6,
  },
  counter: {
    color: theme.colors.white,
    fontSize: 16,
    fontWeight: FontWeight.semibold,
  },
}));
